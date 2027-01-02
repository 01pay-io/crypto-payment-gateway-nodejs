# Changelog

## 1.1.0 (January 2027)

- Prices in another currency: send `price_amount` and `price_currency` instead of the amount in dollars, and 01Pay converts the price at the current rate.
- A call for the list of currencies and their rates.

## 1.0.1 (December 2026)

- Webhooks can be verified on Node 18: before, the check failed there with "crypto is not defined".
- Works on Cloudflare Workers with an older compatibility date, which refuse `redirect: error`. Redirects are still never followed.
- Header names in any case are accepted.
- A connection cut off in the middle of an answer is an `OnePayError` too.

## 1.0.0 (December 2026)

- First public release.
