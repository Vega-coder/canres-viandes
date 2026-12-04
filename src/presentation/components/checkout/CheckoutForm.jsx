import { useMemo } from 'react';
import { FaCreditCard, FaTruck } from 'react-icons/fa6';
import { useLanguage } from '@/presentation/context/LanguageContext.jsx';

export default function CheckoutForm({
    values,
    errors,
    paymentMethod = 'stripe',
    onPaymentMethodChange,
    onChange,
    onSubmit,
    submitting,
}) {
    const { t } = useLanguage();

    const fields = useMemo(
        () => [
            { name: 'fullName', label: t('checkout.full_name'), autoComplete: 'name', span: 2 },
            { name: 'email', label: t('checkout.email'), type: 'email', autoComplete: 'email' },
            { name: 'phone', label: t('checkout.phone'), type: 'tel', autoComplete: 'tel', inputMode: 'numeric' },
            { name: 'city', label: t('checkout.city'), autoComplete: 'address-level2' },
            { name: 'address', label: t('checkout.address'), autoComplete: 'street-address' },
        ],
        [t],
    );

    const isStripe = paymentMethod === 'stripe';
    const isCod = paymentMethod === 'cod';

    return (
        <form onSubmit={onSubmit} noValidate className="space-y-10">
            <section>
                <h2 className="font-display text-2xl">{t('checkout.shipping_title')}</h2>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    {fields.map((f) => (
                        <label key={f.name} className={f.span === 2 ? 'sm:col-span-2' : ''}>
                            <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.15em] text-ink/70">{f.label}</span>
                            <input
                                name={f.name}
                                type={f.type ?? 'text'}
                                autoComplete={f.autoComplete}
                                inputMode={f.inputMode}
                                value={values[f.name]}
                                onChange={onChange}
                                aria-invalid={Boolean(errors[f.name])}
                                className={`input ${errors[f.name] ? 'border-red-700/60' : ''}`}
                            />
                            {errors[f.name] && <span className="mt-1 block text-xs text-red-800">{errors[f.name]}</span>}
                        </label>
                    ))}
                    <label className="sm:col-span-2">
                        <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.15em] text-ink/70">
                            {t('checkout.notes')}
                        </span>
                        <textarea
                            name="notes"
                            rows={3}
                            value={values.notes}
                            onChange={onChange}
                            className="input resize-none"
                            placeholder={t('checkout.notes_placeholder')}
                        />
                    </label>
                </div>
            </section>

            <section>
                <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl">{t('checkout.payment_title')}</h2>
                    <span className="text-[10px] uppercase tracking-wider text-taupe">{t('checkout.payment_secure')}</span>
                </div>

                <div className="mt-6 space-y-4">
                    {/* Opción 1: Pagar en línea (Stripe) */}
                    <button
                        type="button"
                        onClick={() => onPaymentMethodChange?.('stripe')}
                        aria-pressed={isStripe}
                        className={`block w-full text-left border bg-white p-4 sm:p-5 transition-all duration-200 cursor-pointer focus:outline-none ${
                            isStripe
                                ? 'border-gold ring-2 ring-gold/60 shadow-md'
                                : 'border-taupe/25 hover:border-taupe/50 opacity-85 hover:opacity-100'
                        }`}
                    >
                        <div className="flex items-start gap-3.5">
                            <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                    isStripe ? 'border-brand-wine bg-brand-wine' : 'border-taupe/40 bg-white'
                                }`}
                            >
                                {isStripe && <span className="h-2 w-2 rounded-full bg-white" />}
                            </span>
                            <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <FaCreditCard className="h-4 w-4 text-brand-wine" />
                                    <span className="font-semibold text-sm text-ink">
                                        {t('checkout.stripe_label')}
                                    </span>
                                    <span className="rounded bg-gold/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gold-dark">
                                        {t('checkout.recommended')}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs text-taupe leading-relaxed">
                                    {t('checkout.stripe_desc')}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-ink/70">
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">Visa</span>
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">Mastercard</span>
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">American Express</span>
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">Apple Pay</span>
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">Google Pay</span>
                                    <span className="rounded border border-taupe/20 bg-cream/30 px-2 py-0.5">Interac</span>
                                </div>
                            </div>
                        </div>
                    </button>

                    {/* Opción 2: Pago contra entrega / À la livraison / Pay on Delivery */}
                    <button
                        type="button"
                        onClick={() => onPaymentMethodChange?.('cod')}
                        aria-pressed={isCod}
                        className={`block w-full text-left border bg-white p-4 sm:p-5 transition-all duration-200 cursor-pointer focus:outline-none ${
                            isCod
                                ? 'border-brand-wine ring-2 ring-brand-wine/50 shadow-md'
                                : 'border-taupe/25 hover:border-taupe/50 opacity-85 hover:opacity-100'
                        }`}
                    >
                        <div className="flex items-start gap-3.5">
                            <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                    isCod ? 'border-brand-wine bg-brand-wine' : 'border-taupe/40 bg-white'
                                }`}
                            >
                                {isCod && <span className="h-2 w-2 rounded-full bg-white" />}
                            </span>
                            <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <FaTruck className="h-4 w-4 text-brand-wine" />
                                    <span className="font-semibold text-sm text-ink">
                                        {t('checkout.cod_label')}
                                    </span>
                                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-900">
                                        {t('checkout.cod_badge')}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs text-taupe leading-relaxed">
                                    {t('checkout.cod_desc')}
                                </p>
                            </div>
                        </div>
                    </button>

                    {/* Botón de confirmación principal */}
                    <button
                        type="submit"
                        disabled={submitting}
                        className="btn-brand w-full py-4 text-xs font-bold uppercase tracking-[0.15em] shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {submitting ? (
                            <span className="flex items-center justify-center gap-2">
                                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                                </svg>
                                <span>{t('checkout.processing')}</span>
                            </span>
                        ) : (
                            <span>{isCod ? t('checkout.place_order_cod') : t('checkout.place_order')}</span>
                        )}
                    </button>

                    <p className="mt-3 text-center text-[11px] text-taupe leading-relaxed">
                        <a
                            href="/terminos"
                            target="_blank"
                            rel="noreferrer"
                            className="underline hover:text-gold text-ink font-medium"
                        >
                            {t('footer.terms_link')}
                        </a>.
                    </p>
                </div>
            </section>
        </form>
    );
}
