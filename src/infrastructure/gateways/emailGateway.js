// Gateway para enviar notificación automática por correo electrónico al dueño cuando entra un pedido.
const SENT_STORAGE_KEY = 'canres_notified_orders_v1';
const memorySent = new Set();

const wasAlreadyNotified = (code) => {
    if (memorySent.has(code)) return true;
    try {
        const raw = globalThis.sessionStorage?.getItem?.(SENT_STORAGE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) && list.includes(code);
    } catch {
        return false;
    }
};

const markNotified = (code) => {
    memorySent.add(code);
    try {
        const raw = globalThis.sessionStorage?.getItem?.(SENT_STORAGE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        const next = Array.isArray(list) ? [...new Set([...list, code])].slice(-30) : [code];
        globalThis.sessionStorage?.setItem?.(SENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
        // Ignorar si sessionStorage no está disponible
    }
};

export const createEmailNotificationGateway = () => ({
    /**
     * Notifica un nuevo pedido al correo de la carnicería sin bloquear el flujo del cliente si falla.
     * @param {Object} order
     */
    notifyNewOrder: async (order) => {
        if (!order?.code || typeof fetch === 'undefined') return { ok: false };
        const dedupeKey = `${order.code}:${order.paymentMethod}:${order.paymentStatus || 'pending'}`;
        if (wasAlreadyNotified(dedupeKey)) return { ok: true, deduplicated: true };

        try {
            const res = await fetch('/api/notify-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order }),
            });
            const data = await res.json().catch(() => ({}));

            if (res.ok && data.ok) {
                markNotified(dedupeKey);
                return data;
            }

            // Respaldo desde el navegador si FormSubmit requiere origen cliente
            if (data?.needsClientFallback && data.endpoint && data.payload) {
                const clientRes = await fetch(data.endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    body: JSON.stringify(data.payload),
                });
                const clientData = await clientRes.json().catch(() => ({}));
                if (clientRes.ok && (clientData.success === 'true' || clientData.success === true)) {
                    markNotified(dedupeKey);
                    return { ok: true, provider: 'formsubmit-client' };
                }
            }
            return { ok: false };
        } catch (err) {
            console.warn('[Email Notify Warning]:', err?.message || err);
            return { ok: false };
        }
    },
});
