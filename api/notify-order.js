/* global process */
// Serverless function (Vercel) para enviar notificación instantánea de pedido al correo de la tienda.
// Soporta Resend (si RESEND_API_KEY está configurada en Vercel) con respaldo gratuito vía FormSubmit.

const DEFAULT_NOTIFY_EMAIL = 'luiska83@gmail.com';

const formatMoney = (val) => `$${Number(val || 0).toFixed(2)} CAD`;

const formatPhoneForWhatsapp = (rawPhone = '') => {
    const digits = String(rawPhone).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('1') && digits.length === 11) return digits;
    if (digits.startsWith('57') && digits.length === 12) return digits;
    if (digits.length === 10 && digits.startsWith('3')) return `57${digits}`;
    return `1${digits}`;
};

const escapeHtml = (str = '') =>
    String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const buildOrderSummaryPayload = (order) => {
    const isCod = order.paymentMethod === 'cod';
    const paymentLabel = isCod
        ? 'Pago contra entrega / À la livraison (Pendiente confirmación de stock)'
        : order.paymentMethod === 'stripe'
            ? 'Pago en línea (Stripe / Tarjeta / Apple Pay)'
            : order.paymentMethod || 'Online';

    const statusBadge = isCod
        ? 'PENDIENTE DE CONFIRMACIÓN (PAGO CONTRA ENTREGA)'
        : order.paymentStatus === 'APPROVED'
            ? 'PAGADO EN LÍNEA (APROBADO)'
            : 'PENDIENTE DE PAGO EN LÍNEA';

    const itemsLines = (order.items || []).map(
        (i) => `${i.quantity}x ${i.brand ? `${i.brand} ` : ''}${i.name} — ${formatMoney(i.lineTotal ?? i.unitPrice * i.quantity)}`,
    );

    const waPhone = formatPhoneForWhatsapp(order.customer?.phone);
    const waText = encodeURIComponent(
        `Hola ${order.customer?.fullName?.split(' ')[0] || ''}, te escribimos de CANRES Viandes 🥩 sobre tu pedido ${order.code} por ${formatMoney(order.total)}.`,
    );
    const waLink = waPhone ? `https://wa.me/${waPhone}?text=${waText}` : '';

    return {
        isCod,
        paymentLabel,
        statusBadge,
        itemsLines,
        waLink,
    };
};

const buildHtmlEmail = (order, summary) => {
    const rowsHtml = (order.items || [])
        .map(
            (i) => `
            <tr>
                <td style="padding:8px 10px;border-bottom:1px solid #eee;">${Number(i.quantity)} × ${escapeHtml(i.brand ? `${i.brand} ` : '')}${escapeHtml(i.name)}</td>
                <td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:600;">${formatMoney(i.lineTotal ?? i.unitPrice * i.quantity)}</td>
            </tr>`,
        )
        .join('');

    return `
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;background:#faf7f2;padding:24px;border:1px solid #e6dfd5;">
        <div style="background:#380c12;color:#ffffff;padding:20px;text-align:center;">
            <h1 style="margin:0;font-size:20px;letter-spacing:1px;">🥩 NUEVO PEDIDO CANRES VIANDES</h1>
            <p style="margin:6px 0 0;color:#e6d5ac;font-size:13px;">Código: <strong>${escapeHtml(order.code)}</strong></p>
        </div>
        <div style="background:#ffffff;padding:20px;margin-top:16px;border:1px solid #ece5dc;">
            <p style="margin:0 0 12px;padding:10px 12px;background:${summary.isCod ? '#fef3c7' : '#d1fae5'};color:${summary.isCod ? '#92400e' : '#065f46'};font-weight:bold;font-size:13px;border-radius:6px;">
                ${escapeHtml(summary.statusBadge)}
            </p>
            <p style="margin:6px 0;font-size:14px;"><strong>Método de pago:</strong> ${escapeHtml(summary.paymentLabel)}</p>
            <hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />
            <h3 style="margin:0 0 8px;font-size:14px;color:#380c12;">Datos del Cliente</h3>
            <p style="margin:4px 0;font-size:13px;"><strong>Nombre:</strong> ${escapeHtml(order.customer?.fullName)}</p>
            <p style="margin:4px 0;font-size:13px;"><strong>Teléfono:</strong> ${escapeHtml(order.customer?.phone)}</p>
            <p style="margin:4px 0;font-size:13px;"><strong>Correo:</strong> ${escapeHtml(order.customer?.email)}</p>
            <p style="margin:4px 0;font-size:13px;"><strong>Ciudad:</strong> ${escapeHtml(order.customer?.city)}</p>
            <p style="margin:4px 0;font-size:13px;"><strong>Dirección:</strong> ${escapeHtml(order.customer?.address)}</p>
            ${order.customer?.notes ? `<p style="margin:6px 0;font-size:13px;color:#555;"><strong>Notas:</strong> ${escapeHtml(order.customer.notes)}</p>` : ''}
            <hr style="border:none;border-top:1px solid #eee;margin:14px 0;" />
            <h3 style="margin:0 0 8px;font-size:14px;color:#380c12;">Cortes Solicitados</h3>
            <table style="width:100%;border-collapse:collapse;font-size:13px;">${rowsHtml}</table>
            <div style="margin-top:14px;text-align:right;font-size:14px;">
                <p style="margin:4px 0;color:#666;">Subtotal: ${formatMoney(order.subtotal)}</p>
                ${order.vipDiscount > 0 ? `<p style="margin:4px 0;color:#b45309;">Descuento VIP: -${formatMoney(order.vipDiscount)}</p>` : ''}
                <p style="margin:4px 0;color:#666;">Envío: ${order.shipping ? formatMoney(order.shipping) : 'Gratis'}</p>
                <p style="margin:8px 0 0;font-size:18px;font-weight:bold;color:#380c12;">Total: ${formatMoney(order.total)}</p>
            </div>
            <div style="margin-top:20px;text-align:center;">
                ${summary.waLink ? `<a href="${summary.waLink}" style="display:inline-block;background:#15803d;color:#ffffff;padding:12px 20px;text-decoration:none;border-radius:6px;font-weight:bold;font-size:13px;margin:4px;">Confirmar al cliente por WhatsApp</a>` : ''}
                <a href="https://www.lavachecanres.com/admin/pedidos" style="display:inline-block;background:#380c12;color:#ffffff;padding:12px 20px;text-decoration:none;border-radius:6px;font-weight:bold;font-size:13px;margin:4px;">Ver en Panel Admin</a>
            </div>
        </div>
    </div>`;
};

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        const { order } = body || {};

        if (!order || !order.code) {
            return res.status(400).json({ error: 'Falta información del pedido' });
        }

        const notifyEmail = process.env.ORDER_NOTIFY_EMAIL || DEFAULT_NOTIFY_EMAIL;
        const resendKey = process.env.RESEND_API_KEY;
        const summary = buildOrderSummaryPayload(order);
        const subject = `${summary.isCod ? '🚚 [CONTRA ENTREGA]' : '💳 [PAGADO]'} Nuevo Pedido ${order.code} · ${order.customer?.fullName || 'Cliente'} (${formatMoney(order.total)})`;

        // 1. Si hay RESEND_API_KEY configurada, enviar correo HTML directo
        if (resendKey) {
            const fromEmail = process.env.RESEND_FROM_EMAIL || 'CANRES Viandes <onboarding@resend.dev>';
            const resendRes = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${resendKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    from: fromEmail,
                    to: [notifyEmail],
                    reply_to: order.customer?.email || undefined,
                    subject,
                    html: buildHtmlEmail(order, summary),
                }),
            });

            if (resendRes.ok) {
                const data = await resendRes.json().catch(() => ({}));
                return res.status(200).json({ ok: true, provider: 'resend', id: data.id });
            }
        }

        // 2. Respaldo gratuito sin configuración previa: FormSubmit AJAX
        const formPayload = {
            _subject: subject,
            _template: 'table',
            _captcha: 'false',
            _replyto: order.customer?.email || '',
            Pedido: order.code,
            Estado: summary.statusBadge,
            Metodo_de_Pago: summary.paymentLabel,
            Cliente: order.customer?.fullName || '',
            Telefono: order.customer?.phone || '',
            Correo_Cliente: order.customer?.email || '',
            Direccion: `${order.customer?.address || ''}, ${order.customer?.city || ''}`,
            Notas: order.customer?.notes || 'Sin notas',
            Productos: summary.itemsLines.join(' | '),
            Subtotal: formatMoney(order.subtotal),
            Envio: order.shipping ? formatMoney(order.shipping) : 'Gratis',
            Total: formatMoney(order.total),
            WhatsApp_Confirmar_Cliente: summary.waLink || 'No disponible',
            Panel_Admin: 'https://www.lavachecanres.com/admin/pedidos',
        };

        try {
            const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(notifyEmail)}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    Origin: 'https://www.lavachecanres.com',
                    Referer: 'https://www.lavachecanres.com/',
                    'User-Agent': 'CANRES-Viandes-OrderNotifier/1.0',
                },
                body: JSON.stringify(formPayload),
            });

            const fsData = await fsRes.json().catch(() => ({}));
            if (fsRes.ok && (fsData.success === 'true' || fsData.success === true)) {
                return res.status(200).json({ ok: true, provider: 'formsubmit', message: fsData.message });
            }
        } catch (err) {
            console.warn('[Order Email Server Fallback Error]:', err.message);
        }

        // Si el servidor no pudo entregarlo directamente (ej. bloqueo de IP), devolver payload para intento desde navegador
        return res.status(200).json({
            ok: false,
            needsClientFallback: true,
            endpoint: `https://formsubmit.co/ajax/${encodeURIComponent(notifyEmail)}`,
            payload: formPayload,
        });
    } catch (err) {
        console.error('[Notify Order Error]:', err);
        return res.status(500).json({ error: err.message || 'Error al notificar pedido' });
    }
}
