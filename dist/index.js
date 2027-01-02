/* 01Pay API client for Node 18+, Deno, Bun and edge runtimes. No dependencies.

   Safe by default: HTTPS only (except localhost), no redirects, 20 s timeout,
   responses capped at 1 MB, ids checked before they go into a URL, webhook
   signatures compared in constant time with a 5-minute replay window. */
export class OnePayError extends Error {
    status;
    code;
    constructor(message, status = 0, code = null) {
        super(message);
        this.status = status;
        this.code = code;
        this.name = 'OnePayError';
    }
}
const KEY_RE = /^(?:01p|cg)_(live|test)_[A-Za-z0-9_-]{40}$/;
const ID_RE = /^(inv|chk|po|pay|wl)_[A-Za-z0-9]{6,40}$|^c[a-z0-9]{20,30}$/;
const MAX_BYTES = 1_048_576;
const enc = new TextEncoder();
function checkId(id) { if (!ID_RE.test(id))
    throw new OnePayError('Malformed id.'); return encodeURIComponent(id); }
export class OnePay {
    #key;
    #base;
    #timeout;
    #fetch;
    constructor(apiKey, opts) {
        if (!KEY_RE.test(apiKey))
            throw new OnePayError('Malformed API key: expected 01p_live_… or 01p_test_….');
        const u = new URL(opts.baseUrl);
        const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
        if (u.protocol !== 'https:' && !(local && u.protocol === 'http:'))
            throw new OnePayError('baseUrl must be https://');
        if (u.username || u.password || u.search || u.hash)
            throw new OnePayError('baseUrl must be a plain origin.');
        this.#key = apiKey;
        this.#base = u.origin;
        this.#timeout = opts.timeoutMs ?? 20_000;
        this.#fetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
    }
    /* ── coins ── */
    async coins() { return (await this.#call('GET', '/v1/coins')).items; }
    /** The currencies a price may be in now, and the dollars for one unit of each. */
    async currencies() { return (await this.#call('GET', '/v1/currencies')).items; }
    /* ── hosted checkout: send the buyer to pay_url ── */
    /** The same orderId returns the same checkout, a paid or expired one too: look at status, and use a new orderId for a new payment. */
    createCheckout(p) {
        return this.#call('POST', '/v1/checkouts', { order_id: p.orderId, amount_usd: p.amountUsd, price_amount: p.priceAmount, price_currency: p.priceCurrency, description: p.description, coins: p.coins, success_url: p.successUrl, cancel_url: p.cancelUrl, callback_url: p.callbackUrl });
    }
    getCheckout(id) { return this.#call('GET', `/v1/checkouts/${checkId(id)}`); }
    /** H2H: open the invoice for the coin the buyer picked on your own page. */
    pickCoin(checkoutId, network, coin) {
        return this.#call('POST', `/v1/checkouts/${checkId(checkoutId)}/coin`, { network, coin });
    }
    /* ── permanent deposit addresses: one per customer, every deposit credited ── */
    /** The customer's address on a network (tron, or evm for all EVM networks); the same customer always gets the same address. */
    staticWallet(customerId, network) {
        return this.#call('POST', '/v1/static-wallets', { customer_id: customerId, network });
    }
    getStaticWallet(customerId) {
        return this.#call('GET', `/v1/static-wallets?customer_id=${encodeURIComponent(customerId)}`);
    }
    async staticDeposits(q = {}) {
        const qs = new URLSearchParams();
        if (q.customerId)
            qs.set('customer_id', q.customerId);
        if (q.limit)
            qs.set('limit', String(q.limit));
        if (q.before)
            qs.set('before', q.before);
        return (await this.#call('GET', `/v1/static-wallets/deposits${String(qs) && '?' + qs}`)).items;
    }
    /* ── invoices (H2H with the coin chosen up front) ── */
    createInvoice(p) {
        return this.#call('POST', '/v1/invoices', { order_id: p.orderId, amount_usd: p.amountUsd, price_amount: p.priceAmount, price_currency: p.priceCurrency, network: p.network, coin: p.coin, description: p.description, success_url: p.successUrl, callback_url: p.callbackUrl });
    }
    getInvoice(id) { return this.#call('GET', `/v1/invoices/${checkId(id)}`); }
    async listInvoices(q = {}) {
        const qs = new URLSearchParams();
        if (q.orderId)
            qs.set('order_id', q.orderId);
        if (q.status)
            qs.set('status', q.status);
        if (q.limit)
            qs.set('limit', String(q.limit));
        return (await this.#call('GET', '/v1/invoices' + (String(qs) && `?${qs}`))).items;
    }
    /* ── balance and withdrawals ── */
    balances() { return this.#call('GET', '/v1/balances'); }
    async addresses() { return (await this.#call('GET', '/v1/addresses')).items; }
    /** Withdraw to one of your whitelisted addresses. Pass the same idempotencyKey on retries. */
    createPayout(p) {
        if (!/^[\w-]{8,64}$/.test(p.idempotencyKey))
            throw new OnePayError('idempotencyKey: 8–64 letters, digits, - or _.');
        if (!/^\d+(\.\d{1,2})?$/.test(p.amountUsd))
            throw new OnePayError('amountUsd: a string like "125.50".');
        return this.#call('POST', '/v1/payouts', { address_id: p.addressId, amount_usd: p.amountUsd, coin: p.coin }, { 'idempotency-key': p.idempotencyKey });
    }
    getPayout(id) { return this.#call('GET', `/v1/payouts/${checkId(id)}`); }
    async #call(method, path, body, headers = {}) {
        let res;
        try {
            // redirect 'manual': edge runtimes refuse 'error'. A redirect is refused below.
            res = await this.#fetch(this.#base + path, {
                method, redirect: 'manual', signal: AbortSignal.timeout(this.#timeout),
                headers: { authorization: `Bearer ${this.#key}`, accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), 'user-agent': '01pay-node/1.0.1', ...headers },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
        }
        catch (e) {
            throw new OnePayError(`Network error: ${e.message}`);
        }
        if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400))
            throw new OnePayError('Redirects are not followed.', res.status);
        let text;
        try {
            text = await readCapped(res);
        }
        catch (e) {
            throw e instanceof OnePayError ? e : new OnePayError(`Network error: ${e.message}`, res.status);
        }
        let data = null;
        try {
            data = text ? JSON.parse(text) : null;
        }
        catch {
            throw new OnePayError('Response is not JSON.', res.status);
        }
        if (!res.ok)
            throw new OnePayError(String(data?.message ?? `HTTP ${res.status}`), res.status, data?.error ?? null);
        if (!data || typeof data !== 'object')
            throw new OnePayError('Empty response.', res.status);
        return data;
    }
}
async function readCapped(res) {
    const reader = res.body?.getReader();
    if (!reader)
        return '';
    const chunks = [];
    let n = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        n += value.byteLength;
        if (n > MAX_BYTES) {
            await reader.cancel();
            throw new OnePayError('Response too large.', res.status);
        }
        chunks.push(value);
    }
    const all = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) {
        all.set(c, o);
        o += c.byteLength;
    }
    return new TextDecoder().decode(all);
}
/* ── webhooks ── */
/** Node 18 keeps Web Crypto in a module; everywhere else it is a global. The name in a variable: bundlers for the edge must not look for it. */
async function webCrypto() {
    if (globalThis.crypto?.subtle)
        return globalThis.crypto;
    const node = 'node:crypto';
    return (await import(node)).webcrypto;
}
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
function sameText(a, b) {
    if (a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
const header = (h, name) => {
    if (typeof h.get === 'function')
        return h.get(name) ?? '';
    const v = Object.entries(h).find(([k]) => k.toLowerCase() === name)?.[1];
    return Array.isArray(v) ? v[0] ?? '' : v ?? '';
};
/**
 * Check a webhook and return its event. Pass the RAW body exactly as received.
 * Also store event.id and ignore an id you have already handled.
 */
export async function verifyWebhook(rawBody, headers, secret, toleranceSec = 300) {
    if (!secret)
        throw new OnePayError('Webhook: the secret is empty.');
    const ts = header(headers, 'x-01pay-timestamp');
    const sig = header(headers, 'x-01pay-signature');
    if (!/^\d{9,12}$/.test(ts) || !sig.startsWith('v1='))
        throw new OnePayError('Webhook: missing signature headers.');
    if (Math.abs(Date.now() / 1000 - Number(ts)) > toleranceSec)
        throw new OnePayError('Webhook: timestamp outside the allowed window.');
    const { subtle } = await webCrypto();
    const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const want = 'v1=' + hex(await subtle.sign('HMAC', key, enc.encode(`${ts}.${rawBody}`)));
    if (!sameText(want, sig))
        throw new OnePayError('Webhook: bad signature.');
    const ev = JSON.parse(rawBody);
    if (ev?.id !== header(headers, 'x-01pay-event-id'))
        throw new OnePayError('Webhook: event id mismatch.');
    return ev;
}
export default OnePay;
