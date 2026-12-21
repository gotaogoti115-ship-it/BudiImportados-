import type { ShippingOption, ShippingQuote, StoreSettings } from '../src/types.ts';

export interface PackageDimensions {
  weightKg: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
}

export async function lookupAndQuoteShipping(
  rawCep: string,
  subtotal: number,
  pkg: PackageDimensions,
  settings: StoreSettings
): Promise<ShippingQuote> {
  const cep = rawCep.replace(/\D/g, '');
  if (!/^\d{8}$/.test(cep)) {
    throw new Error('CEP inválido. Informe 8 dígitos numéricos.');
  }

  // Real ViaCEP address lookup (hardcoded allowlisted HTTPS host)
  const viaCepRes = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
    headers: { Accept: 'application/json' },
  });

  if (!viaCepRes.ok) {
    throw new Error('Não foi possível consultar o CEP no momento.');
  }

  const address = (await viaCepRes.json()) as {
    erro?: boolean;
    logradouro?: string;
    bairro?: string;
    localidade?: string;
    uf?: string;
  };

  if (address.erro) {
    throw new Error('CEP não encontrado. Verifique os dígitos informados.');
  }

  const uf = String(address.uf || 'SP').toUpperCase();
  const originCep =
    (process.env.CORREIOS_CEP_ORIGEM?.trim() || settings.originCep || '01310100').replace(/\D/g, '');
  const qualifiesFreeShipping =
    settings.freeShippingEnabled && subtotal >= Math.max(0, settings.freeShippingThreshold);

  const safeWeightKg = Math.max(0.1, Number(pkg.weightKg.toFixed(3)));
  const safeHeightCm = Math.max(2, Math.round(pkg.heightCm));
  const safeWidthCm = Math.max(11, Math.round(pkg.widthCm));
  const safeLengthCm = Math.max(16, Math.round(pkg.lengthCm));

  // 1. Live Melhor Envio API (PAC & SEDEX via carrier broker)
  const melhorEnvioToken = process.env.MELHOR_ENVIO_TOKEN?.trim();
  if (melhorEnvioToken) {
    try {
      const meRes = await fetch('https://melhorenvio.com.br/api/v2/me/shipment/calculate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${melhorEnvioToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          from: { postal_code: originCep },
          to: { postal_code: cep },
          package: {
            height: safeHeightCm,
            width: safeWidthCm,
            length: safeLengthCm,
            weight: safeWeightKg,
          },
        }),
      });
      if (meRes.ok) {
        const meList = (await meRes.json()) as Array<{
          id?: number;
          name?: string;
          price?: string;
          delivery_time?: number;
          error?: string;
          company?: { name?: string };
        }>;
        const valid = meList
          .filter((item) => !item.error && item.price && Number(item.price) > 0)
          .slice(0, 4);
        if (valid.length > 0) {
          const options: ShippingOption[] = valid.map((item, idx) => {
            const rawPrice = Number(item.price);
            const isFree = qualifiesFreeShipping && idx === 0;
            const days = Number(item.delivery_time) || 6;
            return {
              id: `me-${item.id ?? idx}`,
              name: isFree ? `${item.name || 'Envio'} (Grátis)` : item.name || 'Envio',
              carrier: item.company?.name || 'Correios',
              price: isFree ? 0 : Number(rawPrice.toFixed(2)),
              daysMin: Math.max(1, days - 1),
              daysMax: days + 1,
              free: isFree,
            };
          });
          return {
            cep,
            street: address.logradouro || '',
            neighborhood: address.bairro || '',
            city: address.localidade || '',
            state: uf,
            options,
            source: 'melhor_envio',
          };
        }
      }
    } catch {
      // Proceed to Correios direct API if Melhor Envio is unavailable
    }
  }

  // 2. Live Correios API Preço e Prazo (PAC 03298 & SEDEX 03220)
  const correiosToken = process.env.CORREIOS_TOKEN?.trim();
  if (correiosToken) {
    try {
      const weightGrams = Math.max(100, Math.round(safeWeightKg * 1000));
      const params = new URLSearchParams({
        cepOrigem: originCep,
        cepDestino: cep,
        psObjeto: String(weightGrams),
        tpObjeto: '2',
        comprimento: String(safeLengthCm),
        largura: String(safeWidthCm),
        altura: String(safeHeightCm),
      });

      const [pacPriceRes, sedexPriceRes, pacPrazoRes, sedexPrazoRes] = await Promise.all([
        fetch(`https://api.correios.com.br/preco/v1/nacional/03298?${params.toString()}`, {
          headers: { Authorization: `Bearer ${correiosToken}`, Accept: 'application/json' },
        }),
        fetch(`https://api.correios.com.br/preco/v1/nacional/03220?${params.toString()}`, {
          headers: { Authorization: `Bearer ${correiosToken}`, Accept: 'application/json' },
        }),
        fetch(
          `https://api.correios.com.br/prazo/v1/nacional/03298?cepOrigem=${originCep}&cepDestino=${cep}`,
          { headers: { Authorization: `Bearer ${correiosToken}`, Accept: 'application/json' } }
        ),
        fetch(
          `https://api.correios.com.br/prazo/v1/nacional/03220?cepOrigem=${originCep}&cepDestino=${cep}`,
          { headers: { Authorization: `Bearer ${correiosToken}`, Accept: 'application/json' } }
        ),
      ]);

      const options: ShippingOption[] = [];
      if (pacPriceRes.ok) {
        const pacData = (await pacPriceRes.json()) as { pcFinal?: string };
        const pacPrazo = pacPrazoRes.ok
          ? ((await pacPrazoRes.json()) as { prazoEntrega?: number }).prazoEntrega || 7
          : 7;
        const rawPac = Number(String(pacData.pcFinal || '0').replace(',', '.'));
        if (rawPac > 0) {
          options.push({
            id: 'pac',
            name: qualifiesFreeShipping ? 'PAC — Frete Grátis' : 'PAC — Correios',
            carrier: 'Correios',
            price: qualifiesFreeShipping ? 0 : Number(rawPac.toFixed(2)),
            daysMin: Math.max(1, pacPrazo - 1),
            daysMax: pacPrazo,
            free: qualifiesFreeShipping,
          });
        }
      }
      if (sedexPriceRes.ok) {
        const sedexData = (await sedexPriceRes.json()) as { pcFinal?: string };
        const sedexPrazo = sedexPrazoRes.ok
          ? ((await sedexPrazoRes.json()) as { prazoEntrega?: number }).prazoEntrega || 3
          : 3;
        const rawSedex = Number(String(sedexData.pcFinal || '0').replace(',', '.'));
        if (rawSedex > 0) {
          options.push({
            id: 'sedex',
            name: 'SEDEX — Correios',
            carrier: 'Correios',
            price: Number(rawSedex.toFixed(2)),
            daysMin: Math.max(1, sedexPrazo - 1),
            daysMax: sedexPrazo,
            free: false,
          });
        }
      }

      if (options.length > 0) {
        return {
          cep,
          street: address.logradouro || '',
          neighborhood: address.bairro || '',
          city: address.localidade || '',
          state: uf,
          options,
          source: 'correios_api',
        };
      }
    } catch {
      // Fall through to honest pending-config state
    }
  }

  // 3. Honest fallback: DO NOT invent fake PAC/SEDEX prices when no carrier API token is configured!
  const freeOption: ShippingOption = {
    id: qualifiesFreeShipping ? 'frete-gratis' : 'a-combinar',
    name: qualifiesFreeShipping ? 'Frete Grátis (Promoção da Loja)' : 'Frete a combinar (Correios via WhatsApp)',
    carrier: 'Correios',
    price: 0,
    daysMin: 0,
    daysMax: 0,
    free: qualifiesFreeShipping,
    toBeArranged: !qualifiesFreeShipping,
  };

  return {
    cep,
    street: address.logradouro || '',
    neighborhood: address.bairro || '',
    city: address.localidade || '',
    state: uf,
    options: [freeOption],
    source: 'pending_config',
    requiresCarrierConfig: true,
    message:
      'Endereço encontrado via ViaCEP. Para exibir valores reais automáticos de PAC e SEDEX, configure a variável CORREIOS_TOKEN ou MELHOR_ENVIO_TOKEN no servidor. Até lá, nenhum valor fictício é exibido e o frete pode ser confirmado pelo WhatsApp.',
  };
}
