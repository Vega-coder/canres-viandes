import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createInMemoryProductRepository } from '@/infrastructure/repositories/inMemoryProductRepository.js';
import { createLocalOrderRepository } from '@/infrastructure/repositories/localOrderRepository.js';
import { createWhatsappGateway } from '@/infrastructure/gateways/whatsappGateway.js';
import { createEmailNotificationGateway } from '@/infrastructure/gateways/emailGateway.js';
import { makePlaceOrder } from '@/application/orders/placeOrder.js';
import { ORDER_STATUS } from '@/domain/orders/order.js';
import { TRANSLATIONS } from '@/presentation/i18n/translations.js';
import { SEED_PRODUCTS } from '@/infrastructure/data/seedProducts.js';

const memoryStorage = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

describe('Flujo de pago contra entrega (COD) y notificaciones', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        try {
            globalThis.sessionStorage?.clear?.();
        } catch {
            // ignore
        }
    });

    it('permite crear un pedido con método contra entrega (cod) en estado pendiente', async () => {
        const productRepository = createInMemoryProductRepository(SEED_PRODUCTS);
        const orderRepository = createLocalOrderRepository(memoryStorage());
        const placeOrder = makePlaceOrder({
            productRepository,
            orderRepository,
            notificationGateway: createWhatsappGateway('15148339822'),
            clock: () => new Date('2026-12-04T12:00:00Z'),
        });

        const customer = {
            fullName: 'Jean Tremblay',
            email: 'jean@montreal.ca',
            phone: '5145551234',
            city: 'Montréal',
            address: '456 Rue Sainte-Catherine',
        };
        const items = [{ productId: 'lomo-ancho-rib-eye', name: 'Lomo Ancho Rib Eye', brand: 'Res AAA', unitPrice: 32, quantity: 2, stock: 10 }];

        const { order, confirmationUrl } = await placeOrder({ items, customer, paymentMethod: 'cod' });
        expect(order.paymentMethod).toBe('cod');
        expect(order.status).toBe(ORDER_STATUS.PENDING);
        expect(order.paymentStatus).toBe('pending');
        expect(confirmationUrl).toContain('https://wa.me/15148339822');
        expect(confirmationUrl).toContain('Contra%20Entrega');
    });

    it('formatea correctamente números canadienses (+1) y colombianos (+57) al escribir al cliente por WhatsApp', () => {
        const gw = createWhatsappGateway('15148339822');
        const caUrl = gw.buildCustomerMessageUrl({
            code: 'CANRES-TEST-1',
            total: 50,
            customer: { fullName: 'Marc Bouchard', phone: '5148339822' },
        });
        expect(caUrl).toContain('https://wa.me/15148339822');

        const coUrl = gw.buildCustomerMessageUrl({
            code: 'CANRES-TEST-2',
            total: 50,
            customer: { fullName: 'Carlos Pérez', phone: '3001234567' },
        });
        expect(coUrl).toContain('https://wa.me/573001234567');
    });

    it('envía notificación al endpoint /api/notify-order sin duplicar ni lanzar error si falla la red', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ ok: true, provider: 'resend' }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const gw = createEmailNotificationGateway();
        const order = { code: 'CANRES-NOTIFY-1', paymentMethod: 'cod', paymentStatus: 'pending', total: 64 };

        const first = await gw.notifyNewOrder(order);
        expect(first.ok).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith('/api/notify-order', expect.objectContaining({ method: 'POST' }));

        const second = await gw.notifyNewOrder(order);
        expect(second.deduplicated).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
        const failed = await gw.notifyNewOrder({ code: 'CANRES-NOTIFY-2', paymentMethod: 'cod', total: 20 });
        expect(failed.ok).toBe(false);
    });

    it('tiene traducciones de pago contra entrega en los 3 idiomas (FR / EN / ES)', () => {
        ['fr', 'en', 'es'].forEach((lang) => {
            expect(TRANSLATIONS[lang].checkout.cod_label).toBeTruthy();
            expect(TRANSLATIONS[lang].checkout.cod_desc).toBeTruthy();
            expect(TRANSLATIONS[lang].checkout.place_order_cod).toBeTruthy();
            expect(TRANSLATIONS[lang].orderConfirmation.cod_status_title).toBeTruthy();
            expect(TRANSLATIONS[lang].orderConfirmation.cod_pending_badge).toBeTruthy();
            expect(TRANSLATIONS[lang].orderConfirmation.cod_pending_msg).toBeTruthy();
        });
    });
});
