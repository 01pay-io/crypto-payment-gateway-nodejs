export type Coin = {
    chain: string;
    network: string;
    ticker: string;
    coin: string;
    decimals: number;
    minUsd: number;
    native: boolean;
    memo: string | null;
};
export type Invoice = PriceView & {
    id: string;
    order_id: string;
    checkout_id: string | null;
    status: string;
    description: string | null;
    amount_usd: number;
    network: string;
    network_name: string;
    coin: string;
    ticker: string;
    amount: string;
    amount_units: string;
    received: string;
    received_units: string;
    seen: string;
    address: string;
    memo: string | null;
    memo_name: string | null;
    price_usd: number;
    expires_at: string;
    paid_at: string | null;
    created_at: string;
    success_url: string | null;
    pay_url: string;
};
/** On an order opened in another currency: its price and the rate used, dollars for one unit. */
type PriceView = {
    price_amount?: number;
    price_currency?: string;
    price_rate?: number;
};
type Dollars = {
    amountUsd: number;
    priceAmount?: undefined;
    priceCurrency?: undefined;
};
/** A price in the shop's own currency; the gateway turns it into dollars once, when the order is opened. */
type OwnPrice = {
    priceAmount: number;
    priceCurrency: string;
    amountUsd?: undefined;
};
export type Currency = {
    currency: string;
    usd: number;
};
export type Checkout = PriceView & {
    id: string;
    order_id: string;
    status: string;
    amount_usd: number;
    description: string | null;
    coins: string[];
    can_change_coin: boolean;
    invoice: Invoice | null;
    pay_url: string;
    success_url: string | null;
    cancel_url: string | null;
    expires_at: string;
    created_at: string;
};
export type Payout = {
    id: string;
    status: string;
    network: string;
    coin: string;
    amount: string;
    fee: string;
    address: string;
    tx_hash: string | null;
    created_at: string;
    [k: string]: unknown;
};
export type WebhookEvent = {
    id: string;
    type: string;
    created: number;
    data: Invoice & Record<string, unknown>;
};
export type StaticWallet = {
    customer_id: string;
    created_at: string;
    addresses: {
        network: string;
        network_name: string;
        address: string;
        coins: string[];
        min_amount_usd: number;
    }[];
};
export type StaticDeposit = {
    id: string;
    customer_id: string;
    network: string;
    network_name: string;
    coin: string;
    address: string;
    amount: string;
    amount_usd: string;
    fee_usd: string;
    net_usd: string;
    txids: string[];
    created_at: string;
};
export declare class OnePayError extends Error {
    readonly status: number;
    readonly code: string | null;
    constructor(message: string, status?: number, code?: string | null);
}
export type ClientOptions = {
    baseUrl: string;
    timeoutMs?: number;
    fetch?: typeof fetch;
};
export declare class OnePay {
    #private;
    constructor(apiKey: string, opts: ClientOptions);
    coins(): Promise<Coin[]>;
    /** The currencies a price may be in now, and the dollars for one unit of each. */
    currencies(): Promise<Currency[]>;
    /** The same orderId returns the same checkout, a paid or expired one too: look at status, and use a new orderId for a new payment. */
    createCheckout(p: (Dollars | OwnPrice) & {
        orderId: string;
        description?: string;
        coins?: string[];
        successUrl?: string;
        cancelUrl?: string;
        callbackUrl?: string;
    }): Promise<Checkout>;
    getCheckout(id: string): Promise<Checkout>;
    /** H2H: open the invoice for the coin the buyer picked on your own page. */
    pickCoin(checkoutId: string, network: string, coin: string): Promise<Invoice>;
    /** The customer's address on a network (tron, or evm for all EVM networks); the same customer always gets the same address. */
    staticWallet(customerId: string, network: string): Promise<StaticWallet>;
    getStaticWallet(customerId: string): Promise<StaticWallet>;
    staticDeposits(q?: {
        customerId?: string;
        limit?: number;
        before?: string;
    }): Promise<StaticDeposit[]>;
    createInvoice(p: (Dollars | OwnPrice) & {
        orderId: string;
        network: string;
        coin: string;
        description?: string;
        successUrl?: string;
        callbackUrl?: string;
    }): Promise<Invoice>;
    getInvoice(id: string): Promise<Invoice>;
    listInvoices(q?: {
        orderId?: string;
        status?: string;
        limit?: number;
    }): Promise<Invoice[]>;
    balances(): Promise<{
        items: {
            currency: string;
            amount: string;
            usd: number;
        }[];
        withdraw: unknown;
    }>;
    addresses(): Promise<{
        id: string;
        network: string;
        address: string;
        label: string | null;
        usable_at: string;
    }[]>;
    /** Withdraw to one of your whitelisted addresses. Pass the same idempotencyKey on retries. */
    createPayout(p: {
        addressId: string;
        amountUsd: string;
        coin?: string;
        idempotencyKey: string;
    }): Promise<Payout>;
    getPayout(id: string): Promise<Payout>;
}
/**
 * Check a webhook and return its event. Pass the RAW body exactly as received.
 * Also store event.id and ignore an id you have already handled.
 */
export declare function verifyWebhook(rawBody: string, headers: Headers | Record<string, string | string[] | undefined>, secret: string, toleranceSec?: number): Promise<WebhookEvent>;
export default OnePay;
