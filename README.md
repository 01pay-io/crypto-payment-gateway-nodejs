[![Crypto payment gateway SDK for Node.js and TypeScript by 01Pay](.github/banner.png)](https://01pay.io)

# Crypto payment gateway SDK for Node.js and TypeScript

Accept USDT, USDC, Bitcoin, Ethereum, Solana and other coins from Node.js. The SDK opens a payment page or an invoice in a chosen coin, checks signed webhooks and has types for every answer. It runs on Node 18.17+, Bun and Deno and has no dependencies.

[Download](https://github.com/01pay-io/crypto-payment-gateway-nodejs/releases/latest) · [API reference](https://app.01pay.io/docs) · [Create an account](https://app.01pay.io/?lang=en#register) · [01pay.io](https://01pay.io)

## Install

```bash
npm install github:01pay-io/crypto-payment-gateway-nodejs
```

The built files are in the repository, so nothing is compiled on your side. The package is not on npm yet.

## Take a payment

```ts
import { OnePay } from '@01pay/sdk'

const pay = new OnePay(process.env.ONEPAY_API_KEY!, { baseUrl: 'https://app.01pay.io' })

const checkout = await pay.createCheckout({
  orderId: 'A-1001',
  amountUsd: 49.9,
  successUrl: 'https://shop.example/thanks',
})
// send the buyer to checkout.pay_url
```

## Prices in another currency

If your prices are not in dollars, send them as they are. 01Pay converts the price at the current rate when the order is opened, and the buyer sees your price and the exact amount in the coin.

```ts
const checkout = await pay.createCheckout({ orderId: 'A-1002', priceAmount: 1000, priceCurrency: 'CZK' })
```

When the order is paid, compare `price_amount` and `price_currency` of the payment with your order. `currencies()` lists the currencies available now.

## Handle the webhook (Express)

```ts
import express from 'express'
import { verifyWebhook } from '@01pay/sdk'

app.post('/hooks/01pay', express.raw({ type: '*/*' }), async (req, res) => {
  let event
  try { event = await verifyWebhook(req.body.toString('utf8'), req.headers, process.env.ONEPAY_WEBHOOK_SECRET!) }
  catch { return res.sendStatus(401) }

  if (event.type === 'invoice.paid') {
    // Ask the API again, then compare the amount with your order
    const inv = await pay.getInvoice(event.data.id)
    if (['paid', 'overpaid'].includes(inv.status) && inv.amount_usd >= orderTotal(inv.order_id)) markPaid(inv.order_id)
  }
  res.sendStatus(200)
})
```

In a Next.js route handler pass `await req.text()` and `req.headers`.

## Show the address on your own page

```ts
const coins = await pay.coins()
const invoice = await pay.pickCoin(checkout.id, 'tron', 'trc20/usdt')
// invoice.address, invoice.amount, invoice.memo
```

## A permanent address for every customer

```ts
const wallet = await pay.staticWallet('user-42', 'evm') // or 'tron'
// wallet.addresses[0].address: every transfer to it arrives as a deposit.received webhook
```

## Test without money

Create a test key (`01p_test_…`) in the [dashboard](https://app.01pay.io), under **API keys**. It comes with its own webhook secret. Create a payment as usual, then finish it with one request, or with a button on the payment page:

```bash
curl -s https://app.01pay.io/v1/test/payments/chk_… \
  -H "Authorization: Bearer $ONEPAY_TEST_KEY" -H "Content-Type: application/json" \
  -d '{"result":"paid"}'
```

You get the same signed webhook as for a real payment. Before you launch, replace both the key and the secret with live ones.

## All methods

| Task | Call | API |
|---|---|---|
| Open a hosted payment page | `createCheckout()` | `POST /v1/checkouts` |
| Read a checkout | `getCheckout()` | `GET /v1/checkouts/:id` |
| Pick a coin on your own page | `pickCoin()` | `POST /v1/checkouts/:id/coin` |
| Coins, networks and minimums | `coins()` | `GET /v1/coins` |
| Currencies a price may be in | `currencies()` | `GET /v1/currencies` |
| Invoice in a chosen coin (H2H) | `createInvoice()` | `POST /v1/invoices` |
| Read an invoice | `getInvoice()` | `GET /v1/invoices/:id` |
| Find invoices | `listInvoices()` | `GET /v1/invoices` |
| Permanent address for a customer | `staticWallet()` | `POST /v1/static-wallets` |
| Issued addresses of a customer | `getStaticWallet()` | `GET /v1/static-wallets` |
| Deposits to permanent addresses | `staticDeposits()` | `GET /v1/static-wallets/deposits` |
| Balance | `balances()` | `GET /v1/balances` |
| Saved withdrawal addresses | `addresses()` | `GET /v1/addresses` |
| Request a withdrawal | `createPayout()` | `POST /v1/payouts` |
| Withdrawal status | `getPayout()` | `GET /v1/payouts/:id` |

Withdrawals go only to addresses you saved in the dashboard and need a key with the "Withdraw" permission. Errors come as `OnePayError` with `status` and `code`.

## Payment statuses

| Status | Meaning |
|---|---|
| `pending` | No confirmed payment yet |
| `partial` | Less arrived; the buyer can add the rest to the same address |
| `paid`, `overpaid` | Paid. Deliver the order |
| `expired` | The time to pay ran out |
| `late` | Money arrived after that: it is on your balance, the order is not paid |

## Three rules

- **The API key stays on your server.** Never in a browser, a mobile app or a public repository.
- **The buyer coming back is not proof of payment.** Ask the API.
- **Verify every webhook** against the raw body, before any JSON parsing. The function for it is in this SDK.

## Coins and minimum amounts

| Coin | Network | Invoices from |
|---|---|---|
| USDT, USDC | Polygon | $1 |
| USDT, USDC, BNB | BNB Smart Chain | $2 |
| USDT, USDC, SOL | Solana | $2 |
| USDC, ETH | Base | $1 / $2 |
| USDT | TRON (TRC-20) | $10 |
| BTC | Bitcoin Lightning | $1 |
| BTC | Bitcoin | $20 |
| LTC, DOGE, BCH, DASH | own networks | $5 |
| ETH | Ethereum | $20 |

The [full list](https://01pay.io/accept/) has more than 30 coins on 24 networks. `GET /v1/coins` returns the ones that are available now.

## FAQ

### Does it work with Next.js, Express or NestJS?

Yes. It uses only `fetch` and Web Crypto. Call it from server code: the API key must not reach the browser.

### CommonJS or ES modules?

The package is an ES module. From CommonJS use `await import('@01pay/sdk')`.

### How much does 01Pay cost?

The SDK is free. The fee is 0.4% of each credited payment, with no monthly cost. See [pricing](https://01pay.io/pricing/).

## Help

Bugs and ideas: open an issue, without API keys and customer data. Your account or a payment: [support@01pay.io](mailto:support@01pay.io). Vulnerabilities: see [SECURITY.md](SECURITY.md).

## More from 01Pay

- Shops: [WooCommerce](https://github.com/01pay-io/woocommerce-crypto-payment-gateway) · [PrestaShop](https://github.com/01pay-io/prestashop-crypto-payment-gateway) · [Magento 2](https://github.com/01pay-io/magento-2-crypto-payment-gateway) · [OpenCart](https://github.com/01pay-io/opencart-crypto-payment-gateway) · [Easy Digital Downloads](https://github.com/01pay-io/easy-digital-downloads-crypto-payment-gateway) · [Paid Memberships Pro](https://github.com/01pay-io/paid-memberships-pro-crypto-payment-gateway)
- Hosting billing: [WHMCS](https://github.com/01pay-io/whmcs-crypto-payment-gateway) · [Blesta](https://github.com/01pay-io/blesta-crypto-payment-gateway) · [WISECP](https://github.com/01pay-io/wisecp-crypto-payment-gateway) · [FOSSBilling](https://github.com/01pay-io/fossbilling-crypto-payment-gateway) · [Paymenter](https://github.com/01pay-io/paymenter-crypto-payment-gateway)
- Forums and game servers: [XenForo](https://github.com/01pay-io/xenforo-crypto-payment-gateway) · [Invision Community](https://github.com/01pay-io/invision-community-crypto-payment-gateway) · [Azuriom](https://github.com/01pay-io/azuriom-crypto-payment-gateway)
- SDKs: [Python](https://github.com/01pay-io/crypto-payment-gateway-python) · [PHP](https://github.com/01pay-io/crypto-payment-gateway-php) · [Laravel](https://github.com/01pay-io/crypto-payment-gateway-laravel) · [Go](https://github.com/01pay-io/crypto-payment-gateway-go) · [C# and .NET](https://github.com/01pay-io/crypto-payment-gateway-dotnet) · [Java and Kotlin](https://github.com/01pay-io/crypto-payment-gateway-java) · [Ruby](https://github.com/01pay-io/crypto-payment-gateway-ruby)
- Telegram bots: [Python](https://github.com/01pay-io/telegram-crypto-payments-python) · [Node.js](https://github.com/01pay-io/telegram-crypto-payments-nodejs)
- [MCP server for AI agents](https://github.com/01pay-io/crypto-payments-mcp-server) · [Postman collection](https://github.com/01pay-io/crypto-payment-api-postman)

## License

[MIT](LICENSE). Made by [01Pay](https://01pay.io).
