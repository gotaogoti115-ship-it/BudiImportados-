import fs from 'node:fs';
import path from 'node:path';
import type {
  Coupon,
  CustomerReview,
  Order,
  Product,
  PromoBanner,
  StoreSettings,
} from '../src/types.ts';

export interface AdminAuthRecord {
  username: string;
  passwordHash: string;
  salt: string;
  recoveryHash?: string;
  recoverySalt?: string;
  claimedAt: string;
}

export interface PersistedDatabase {
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  banners: PromoBanner[];
  reviews: CustomerReview[];
  settings: StoreSettings;
  adminAuth: AdminAuthRecord | null;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const CAMPAIGN_IMAGES = {
  hero: '/src/assets/images/hero_dibes_campaign_1797885898401.jpg',
  european: '/src/assets/images/banner_european_clubs_1797885898567.jpg',
  brazilian: '/src/assets/images/banner_brazilian_passion_1797885899333.jpg',
  retro: '/src/assets/images/banner_retro_collection_1797885899388.jpg',
  player: '/src/assets/images/banner_player_version_1797885899308.jpg',
  showroom: '/src/assets/images/banner_national_teams_1797885900379.jpg',
};

const DEFAULT_DIMENSIONS = {
  weightKg: 0.28,
  heightCm: 4,
  widthCm: 24,
  lengthCm: 30,
};

function createSeedProducts(): Product[] {
  return [];
}

function createSeedBanners(): PromoBanner[] {
  return [
    {
      id: 'banner-hero-main',
      title: 'VISTA A PAIXÃO PELO FUTEBOL.',
      subtitle: 'As camisas dos maiores clubes e seleções do mundo estão aqui.',
      ctaLabel: 'COMPRAR AGORA',
      ctaTarget: 'catalog',
      imageUrl: CAMPAIGN_IMAGES.hero,
      active: true,
      order: 1,
    },
    {
      id: 'banner-european',
      title: 'Clubes Europeus',
      subtitle: 'Real Madrid, Barcelona, Manchester City, Liverpool, PSG e Bayern.',
      ctaLabel: 'Explorar Europa',
      ctaTarget: 'clubes-europeus',
      imageUrl: CAMPAIGN_IMAGES.european,
      active: true,
      order: 2,
    },
    {
      id: 'banner-brazilian',
      title: 'Clubes Brasileiros',
      subtitle: 'Flamengo, Palmeiras, Corinthians, São Paulo e Santos.',
      ctaLabel: 'Explorar Brasil',
      ctaTarget: 'clubes-brasileiros',
      imageUrl: CAMPAIGN_IMAGES.brazilian,
      active: true,
      order: 3,
    },
    {
      id: 'banner-retro',
      title: 'Coleção Retrô',
      subtitle: 'Mantos históricos que marcaram gerações do futebol mundial.',
      ctaLabel: 'Ver Clássicos',
      ctaTarget: 'retro',
      imageUrl: CAMPAIGN_IMAGES.retro,
      active: true,
      order: 4,
    },
    {
      id: 'banner-player',
      title: 'Versão Jogador',
      subtitle: 'Tecido micro-perfurado, corte atlético e acabamento de alta performance.',
      ctaLabel: 'Ver Versão Jogador',
      ctaTarget: 'versao-jogador',
      imageUrl: CAMPAIGN_IMAGES.player,
      active: true,
      order: 5,
    },
    {
      id: 'banner-national',
      title: 'Seleções Mundiais',
      subtitle: 'Brasil, Argentina, Portugal, França, Alemanha, Itália e Espanha.',
      ctaLabel: 'Ver Seleções',
      ctaTarget: 'selecoes',
      imageUrl: CAMPAIGN_IMAGES.showroom,
      active: true,
      order: 6,
    },
  ];
}

function createSeedCoupons(): Coupon[] {
  return [
    {
      id: 'cpn-bemvindo',
      code: 'BEMVINDO10',
      description: '10% de desconto na primeira compra',
      type: 'percent',
      value: 10,
      minOrderValue: 199,
      maxUses: 500,
      usedCount: 0,
      expiresAt: '2027-12-31',
      active: true,
    },
    {
      id: 'cpn-dibes30',
      code: 'DIBES30',
      description: 'R$ 30 de desconto em pedidos acima de R$ 350',
      type: 'fixed',
      value: 30,
      minOrderValue: 350,
      maxUses: 200,
      usedCount: 0,
      expiresAt: '2027-12-31',
      active: true,
    },
  ];
}

function createDefaultSettings(): StoreSettings {
  return {
    storeName: 'DIBES IMPORTADOS',
    tagline: 'VISTA A PAIXÃO PELO FUTEBOL.',
    subtitle: 'As camisas dos maiores clubes e seleções do mundo estão aqui.',
    whatsappNumber: '5518997148857',
    instagramHandle: '@dibesimportados',
    supportEmail: 'contato@dibesimportados.com.br',
    customDomain: 'dibesimportados.com.br',
    originCep: '01310100',
    freeShippingThreshold: 399,
    freeShippingEnabled: true,
    pixKey: '18 997148857',
    pixKeyType: 'phone',
    pixReceiverName: 'DIBES IMPORTADOS',
    pixCity: 'SAO PAULO',
    activeGateway: 'mercadopago',
    pixDiscountPercent: 0,
    maxInstallments: 12,
    interestFreeInstallments: 3,
    monthlyInterestRate: 1.99,
    enablePix: true,
    enableCreditCard: true,
    enableDebitCard: true,
    enableBoleto: true,
    enableDigitalWallet: true,
    exchangePolicy:
      'Você tem até 30 dias corridos após o recebimento para solicitar troca ou devolução de produtos sem uso, com etiquetas intactas e na embalagem original. Em caso de defeito de fabricação, o frete de troca é integralmente por conta da DIBES IMPORTADOS. Para iniciar sua solicitação, informe o número do pedido pelo nosso WhatsApp oficial ou e-mail de suporte.',
    privacyPolicy:
      'A DIBES IMPORTADOS respeita integralmente a LGPD (Lei nº 13.709/2018). Os dados cadastrais coletados no checkout (nome, CPF, e-mail, telefone e endereço) são utilizados exclusivamente para emissão do pedido, processamento seguro de pagamento junto ao intermediador escolhido e entrega. Nunca armazenamos números completos de cartão de crédito ou códigos de segurança em nossos servidores.',
    termsOfUse:
      'Ao realizar um pedido na DIBES IMPORTADOS, o cliente confirma a veracidade dos dados informados para entrega e faturamento. Os prazos de envio passam a contar a partir da confirmação do pagamento pelo intermediador financeiro. Ofertas, estoques por tamanho e cupons promocionais estão sujeitos à disponibilidade no momento da finalização da compra.',
    shippingPolicy:
      'Todos os pedidos são despachados com código de rastreamento enviado após a postagem. O prazo estimado varia conforme o CEP de destino e a modalidade selecionada (PAC, SEDEX ou Expresso). Pedidos acima do valor configurado de frete grátis recebem envio gratuito automaticamente na modalidade econômica.',
    faqs: [
      {
        id: 'faq-1',
        question: 'Qual a diferença entre a Versão Torcedor e a Versão Jogador?',
        answer:
          'A Versão Torcedor possui modelagem mais confortável para o dia a dia e geralmente conta com escudo bordado. A Versão Jogador tem corte atlético mais justo ao corpo, tecido micro-perfurado ultraleve e escudo aplicado a calor, priorizando performance e leveza.',
      },
      {
        id: 'faq-2',
        question: 'Como funciona o pagamento via PIX?',
        answer:
          'Ao selecionar PIX no checkout, o sistema gera o QR Code, código Copia e Cola e os dados da chave PIX com o valor exato do pedido. Quando o intermediador de pagamento (Mercado Pago, PagBank ou Pagar.me) estiver conectado, a confirmação é automática; caso contrário, você pode informar o pagamento diretamente na tela do pedido.',
      },
      {
        id: 'faq-3',
        question: 'É seguro pagar com cartão de crédito na loja?',
        answer:
          'Sim. A DIBES IMPORTADOS nunca armazena números completos de cartão ou CVV. Todas as transações são processadas diretamente em ambiente criptografado do intermediador de pagamento configurado pelo administrador.',
      },
      {
        id: 'faq-4',
        question: 'Como acompanho a entrega do meu pedido?',
        answer:
          'Você pode consultar o status e o código de rastreamento a qualquer momento na página "Rastrear Pedido" usando o número do pedido e seu e-mail ou últimos dígitos do CPF, ou solicitando suporte direto pelo WhatsApp.',
      },
      {
        id: 'faq-5',
        question: 'Qual o prazo para troca de tamanho?',
        answer:
          'Você tem até 30 dias corridos após o recebimento para solicitar troca de tamanho, desde que a camisa esteja sem uso e com todas as etiquetas originais.',
      },
    ],
  };
}

function createInitialDb(): PersistedDatabase {
  return {
    products: createSeedProducts(),
    orders: [],
    coupons: createSeedCoupons(),
    banners: createSeedBanners(),
    reviews: [],
    settings: createDefaultSettings(),
    adminAuth: null,
  };
}

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

let cachedDb: PersistedDatabase | null = null;

export function loadDatabase(): PersistedDatabase {
  if (cachedDb) return cachedDb;
  ensureDirectories();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      const fallback = createInitialDb();
      cachedDb = {
        products: (Array.isArray(parsed.products) ? parsed.products : fallback.products).map((p) => ({
          ...DEFAULT_DIMENSIONS,
          ...p,
        })),
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        coupons: Array.isArray(parsed.coupons) ? parsed.coupons : fallback.coupons,
        banners: Array.isArray(parsed.banners) ? parsed.banners : fallback.banners,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
        settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
        adminAuth: parsed.adminAuth
          ? {
              username: parsed.adminAuth.username || 'admin',
              passwordHash: parsed.adminAuth.passwordHash,
              salt: parsed.adminAuth.salt,
              recoveryHash: parsed.adminAuth.recoveryHash,
              recoverySalt: parsed.adminAuth.recoverySalt,
              claimedAt: parsed.adminAuth.claimedAt,
            }
          : null,
      };
      return cachedDb;
    } catch {
      const fresh = createInitialDb();
      fresh.products = fresh.products.map((p) => ({ ...DEFAULT_DIMENSIONS, ...p }));
      saveDatabase(fresh);
      return fresh;
    }
  }
  const fresh = createInitialDb();
  fresh.products = fresh.products.map((p) => ({ ...DEFAULT_DIMENSIONS, ...p }));
  saveDatabase(fresh);
  return fresh;
}

export function saveDatabase(db: PersistedDatabase): void {
  ensureDirectories();
  cachedDb = db;
  const tempPath = `${STORE_PATH}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
}
