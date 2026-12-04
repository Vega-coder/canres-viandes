// Composition root: único lugar donde se eligen las implementaciones concretas
// y se inyectan en los casos de uso. La UI solo importa `useCases` / `adminUseCases` desde aquí.
import { supabase, isSupabaseConfigured } from './supabase/client.js';
import { createInMemoryProductRepository } from './repositories/inMemoryProductRepository.js';
import { SEED_PRODUCTS } from './data/seedProducts.js';
import { createLocalOrderRepository } from './repositories/localOrderRepository.js';
import { createSupabaseProductRepository } from './repositories/supabaseProductRepository.js';
import { createSupabaseOrderRepository } from './repositories/supabaseOrderRepository.js';
import { createSupabaseReviewRepository } from './repositories/supabaseReviewRepository.js';
import { createWhatsappGateway } from './gateways/whatsappGateway.js';
import { createEmailNotificationGateway } from './gateways/emailGateway.js';
import { createWompiGateway } from './gateways/wompiGateway.js';
import { createStripeGateway } from './gateways/stripeGateway.js';
import { createShippingGateway } from './gateways/shippingGateway.js';
import { createGroqGateway } from './gateways/groqGateway.js';
import { buildCatalogSummary } from '@/domain/catalog/catalogSummary.js';
import { createSupabaseAuthGateway, createDemoAuthGateway } from './gateways/authGateways.js';
import { createCloudinaryImageStorage, createSupabaseImageStorage, createDataUrlImageStorage } from './gateways/imageStorage.js';
import {
    makeBrowseCatalog, makeGetProductDetail, makeGetHomeShowcase,
    makeGetBrandsCatalog, makeGetBrandDetail,
} from '@/application/catalog/catalogUseCases.js';
import { makePlaceOrder, makeGetOrder } from '@/application/orders/placeOrder.js';
import {
    makeGenerateShippingGuide, makeGetShippingTracking, makePrintShippingLabel,
} from '@/application/orders/shippingUseCases.js';
import { calculatePackageSpecs, CARRIERS } from '@/domain/orders/shipping.js';
import {
    makeListProductsForAdmin, makeGetProductForAdmin, makeSaveProduct, makeDeleteProduct, makeToggleProductActive,
} from '@/application/admin/productAdmin.js';
import { makeListOrders, makeChangeOrderStatus, makeGetDashboard } from '@/application/admin/orderAdmin.js';
import { makeListCustomers, makeToggleCustomerVip, makeGetVipConfig, makeSaveVipConfig } from '@/application/admin/customerAdmin.js';
import {
    makeSignInAdmin, makeGetCurrentAdmin, makeSignOut,
    makeSignInCustomer, makeSignUpCustomer, makeSignInWithGoogle, makeGetCurrentUser, makeGetUserOrders,
    makeResetPassword, makeUpdatePassword,
} from '@/application/auth/authUseCases.js';
import { makeSubmitProductReview } from '@/application/reviews/reviewUseCases.js';

const env = import.meta.env ?? {};

// Número oficial de WhatsApp de atención al cliente de CANRES Viandes (+1 514 833-9822 / Montreal, QC, Canadá).
// Neutraliza teléfonos dummy o números anteriores para asegurar el enlace oficial a Canadá.
const envPhone = String(env.VITE_STORE_WHATSAPP || '').trim().replace(/\D/g, '');
const isOldOrDummyPhone = !envPhone ||
    envPhone.includes('3000000000') ||
    envPhone === '573000000000' ||
    envPhone === '3000000000' ||
    envPhone.startsWith('573000') ||
    envPhone === '573146160642' ||
    envPhone === '3146160642';

export const STORE_WHATSAPP = isOldOrDummyPhone
    ? '15148339822'
    : (envPhone.length === 10 && envPhone.startsWith('514') ? `1${envPhone}` : (envPhone.startsWith('1') ? envPhone : envPhone));

export const STORE_WHATSAPP_DISPLAY = '+1 (514) 833-9822';
export const STORE_INSTAGRAM = env.VITE_STORE_INSTAGRAM || 'https://www.instagram.com/lesviandescanres/';
export const STORE_FACEBOOK = env.VITE_STORE_FACEBOOK || 'https://www.facebook.com/profile.php?id=61565120490497';
export const isDemoMode = !isSupabaseConfigured;
export const isAutoShippingEnabled = env.VITE_SHIPPING_AUTO_GENERATE !== 'false';
export const defaultCarrierId = env.VITE_SHIPPING_DEFAULT_CARRIER || 'coordinadora';

// Credenciales del panel en modo demo (ver .env.example). Con Supabase se usa Supabase Auth.
export const DEMO_ADMIN = Object.freeze({
    email: env.VITE_DEMO_ADMIN_EMAIL || 'admin@canres.com',
    password: env.VITE_DEMO_ADMIN_PASSWORD || 'Canres2026!',
});

if (typeof window !== 'undefined') {
    // Limpia cualquier catálogo viejo guardado en el navegador
    try {
        localStorage.removeItem('ap_products');
        localStorage.removeItem('ap_cart');
        localStorage.removeItem('ap_wishlist');
        localStorage.removeItem('ap_recently_viewed');
        localStorage.removeItem('canres_catalog_cache_v3');
        localStorage.removeItem('canres_catalog_cache_v4');
        localStorage.removeItem('canres_products_v4');
        sessionStorage.removeItem('canres_catalog_cache_v3');
        sessionStorage.removeItem('canres_catalog_cache_v4');
    } catch {
        // Ignorar si el almacenamiento está restringido en modo incógnito
    }
}

if (isDemoMode) {
    console.info('[CANRES Viandes] Supabase no configurado.');
}

const productRepository = isDemoMode
    ? createInMemoryProductRepository(SEED_PRODUCTS, globalThis.localStorage)
    : createSupabaseProductRepository(supabase);

let generateShippingGuideFn;

const orderRepository = isDemoMode
    ? createLocalOrderRepository(globalThis.localStorage, {
        onSaved: (order) => productRepository.decrementStock(order.items),
        onWompiApproved: (order) => productRepository.decrementStock(order.items),
        onPaymentApproved: async (order) => {
            if (isAutoShippingEnabled && !order.shippingGuideNumber && generateShippingGuideFn) {
                try {
                    await generateShippingGuideFn({ orderCode: order.code, carrierId: defaultCarrierId });
                } catch (e) {
                    console.warn('[Auto-Shipping] Falló generación local:', e.message);
                }
            }
        },
    })
    : createSupabaseOrderRepository(supabase);

const notificationGateway = createWhatsappGateway(STORE_WHATSAPP);

const wompiGateway = createWompiGateway();
const stripeGateway = createStripeGateway();
const emailGateway = createEmailNotificationGateway();

const shippingGateway = createShippingGateway();

const generateShippingGuide = makeGenerateShippingGuide({ orderRepository, shippingGateway });
generateShippingGuideFn = generateShippingGuide;

const getShippingTracking = makeGetShippingTracking({ orderRepository, shippingGateway });
const printShippingLabel = makePrintShippingLabel({ shippingGateway });

const handleUpdateWompiPayment = async (code, transactionId, status) => {
    await orderRepository.updateWompiPayment(code, transactionId, status);
    if (status === 'APPROVED' && isAutoShippingEnabled) {
        try {
            const current = await orderRepository.findByCode(code);
            if (current && !current.shippingGuideNumber) {
                await generateShippingGuide({ orderCode: code, carrierId: defaultCarrierId });
            }
        } catch (shippingErr) {
            console.warn('[Auto-Shipping] No se pudo generar la guía automáticamente:', shippingErr.message);
        }
    }
};

const handleUpdateStripePayment = async (code, sessionId, status) => {
    await orderRepository.updateStripePayment?.(code, sessionId, status);
    const isApproved = status === 'paid' || status === 'APPROVED';
    if (isApproved && isAutoShippingEnabled) {
        try {
            const current = await orderRepository.findByCode(code);
            if (current && !current.shippingGuideNumber) {
                await generateShippingGuide({ orderCode: code, carrierId: defaultCarrierId });
            }
        } catch (shippingErr) {
            console.warn('[Auto-Shipping] No se pudo generar la guía automáticamente:', shippingErr.message);
        }
    }
};

const authGateway = isDemoMode ? createDemoAuthGateway(DEMO_ADMIN) : createSupabaseAuthGateway(supabase);

const cloudinaryCloudName = env.VITE_CLOUDINARY_CLOUD_NAME || 'v3zsy3cm';
const cloudinaryPreset = env.VITE_CLOUDINARY_UPLOAD_PRESET || 'canres_preset';

const imageStorage = cloudinaryCloudName
    ? createCloudinaryImageStorage({ cloudName: cloudinaryCloudName, uploadPreset: cloudinaryPreset })
    : (isDemoMode ? createDataUrlImageStorage() : createSupabaseImageStorage(supabase));

const reviewRepository = createSupabaseReviewRepository(supabase);
const submitProductReview = makeSubmitProductReview({ reviewRepository, authGateway });

const groqGateway = createGroqGateway();

const getDynamicCatalogSummary = async () => {
    try {
        const products = await productRepository.findAll();
        return buildCatalogSummary(products);
    } catch (err) {
        console.warn('[Chatbot RAG] Error al cargar catálogo en vivo:', err);
        return '';
    }
};

export const useCases = Object.freeze({
    sendChatMessage: async (messages, sessionLang = 'fr') => {
        const catalogSummary = await getDynamicCatalogSummary();
        return groqGateway.sendChat(messages, catalogSummary, sessionLang);
    },
    browseCatalog: makeBrowseCatalog({ productRepository }),
    getProductDetail: makeGetProductDetail({ productRepository }),
    getHomeShowcase: makeGetHomeShowcase({ productRepository }),
    getBrandsCatalog: makeGetBrandsCatalog({ productRepository }),
    getBrandDetail: makeGetBrandDetail({ productRepository }),
    getProductReviews: (productId) => reviewRepository.findByProductId(productId),
    submitProductReview: (reviewData) => submitProductReview(reviewData),
    voteReviewHelpful: (reviewId) => reviewRepository.incrementHelpful(reviewId),
    placeOrder: makePlaceOrder({ productRepository, orderRepository, notificationGateway }),
    notifyOrderEmail: (order) => emailGateway.notifyNewOrder(order),
    getOrderWhatsappUrl: (order) => notificationGateway.buildOrderMessageUrl(order),
    getOrder: makeGetOrder({ orderRepository }),
    openWompiCheckout: (params) => wompiGateway.openCheckout(params),
    getWompiTransactionStatus: (id) => wompiGateway.getTransactionStatus(id),
    updateWompiPayment: handleUpdateWompiPayment,
    isWompiSandbox: wompiGateway.isSandbox,
    openStripeCheckout: (params) => stripeGateway.openCheckout(params),
    getStripeSessionStatus: (id) => stripeGateway.getSessionStatus(id),
    updateStripePayment: handleUpdateStripePayment,
    stripePublicKey: stripeGateway.publicKey,
    getShippingTracking: (orderCode) => getShippingTracking(orderCode),
    getAvailableCarriers: () => shippingGateway.getCarriers(),
    calculatePackageSpecs: (order) => calculatePackageSpecs(order),
    printShippingLabel: (order) => printShippingLabel(order),
    signInCustomer: makeSignInCustomer({ authGateway }),
    signInWithGoogle: makeSignInWithGoogle({ authGateway }),
    signUpCustomer: makeSignUpCustomer({ authGateway }),
    signOutCustomer: makeSignOut({ authGateway }),
    getCurrentUser: makeGetCurrentUser({ authGateway }),
    getUserOrders: makeGetUserOrders({ authGateway }),
    resetPassword: makeResetPassword({ authGateway }),
    updatePassword: makeUpdatePassword({ authGateway }),
    onAuthStateChange: (cb) => authGateway.onAuthStateChange?.(cb),
    exchangeCodeForSession: (code) => authGateway.exchangeCodeForSession?.(code),
    updateUserWishlist: (wishlist) => authGateway.updateUserWishlist?.(wishlist),
    getVipConfig: makeGetVipConfig({ supabase }),
});

export const adminUseCases = Object.freeze({
    signIn: makeSignInAdmin({ authGateway }),
    signOut: makeSignOut({ authGateway }),
    getCurrentAdmin: makeGetCurrentAdmin({ authGateway }),
    getDashboard: makeGetDashboard({ orderRepository, productRepository }),
    listProducts: makeListProductsForAdmin({ productRepository }),
    getProduct: makeGetProductForAdmin({ productRepository }),
    saveProduct: makeSaveProduct({ productRepository }),
    deleteProduct: makeDeleteProduct({ productRepository }),
    toggleProductActive: makeToggleProductActive({ productRepository }),
    listOrders: makeListOrders({ orderRepository }),
    changeOrderStatus: makeChangeOrderStatus({ orderRepository }),
    listCustomers: makeListCustomers({ supabase, orderRepository }),
    toggleCustomerVip: makeToggleCustomerVip({ supabase }),
    getVipConfig: makeGetVipConfig({ supabase }),
    saveVipConfig: makeSaveVipConfig({ supabase }),
    generateShippingGuide: (params) => generateShippingGuide(params),
    quoteShippingRates: (order) => shippingGateway.quoteRates({ order }),
    getShippingTracking: (orderCode) => getShippingTracking(orderCode),
    printShippingLabel: (order) => printShippingLabel(order),
    getAvailableCarriers: () => shippingGateway.getCarriers(),
    calculatePackageSpecs: (order) => calculatePackageSpecs(order),
    uploadImage: (file) => imageStorage.upload(file),
    customerMessageUrl: (order) => notificationGateway.buildCustomerMessageUrl(order),
});
