// Offline: no account, no network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { OnePay, verifyWebhook } from '../dist/index.js'

const KEY = '01p_test_' + 'x'.repeat(40), SECRET = 'test-secret-not-real', BASE = 'https://pay.example.com'
const now = () => Math.floor(Date.now() / 1000)
const body = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', created: now(), data: { id: 'inv_1', order_id: 'tg_abc' } })
const sign = (ts, b = body) => ({ 'x-01pay-timestamp': String(ts), 'x-01pay-event-id': 'evt_1', 'x-01pay-signature': 'v1=' + createHmac('sha256', SECRET).update(`${ts}.${b}`).digest('hex') })

test('a genuine webhook is accepted, others are refused', async () => {
  assert.equal((await verifyWebhook(body, sign(now()), SECRET)).type, 'invoice.paid')
  await assert.rejects(verifyWebhook(body + ' ', sign(now()), SECRET), /bad signature/)
  await assert.rejects(verifyWebhook(body, sign(now() - 900), SECRET), /timestamp/)
  await assert.rejects(verifyWebhook(body, { ...sign(now()), 'x-01pay-event-id': 'evt_2' }, SECRET), /event id/)
})

test('the key goes only to an https address, ids are checked', async () => {
  assert.throws(() => new OnePay(KEY, { baseUrl: 'http://pay.example.com' }), /https/)
  assert.throws(() => new OnePay('nope', { baseUrl: BASE }), /API key/)
  const calls = []
  const op = new OnePay(KEY, { baseUrl: BASE, fetch: async (u, o) => { calls.push([u, o]); return new Response('{"id":"chk_1","pay_url":"x"}') } })
  assert.throws(() => op.getInvoice('../../admin'), /Malformed id/)
  await op.createCheckout({ orderId: 'A-1', amountUsd: 5 })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], BASE + '/v1/checkouts')
  assert.equal(calls[0][1].redirect, 'manual')
  const away = new OnePay(KEY, { baseUrl: BASE, fetch: async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/' } }) })
  await assert.rejects(away.createCheckout({ orderId: 'A-1', amountUsd: 5 }))
  assert.deepEqual(JSON.parse(calls[0][1].body), { order_id: 'A-1', amount_usd: 5 })
})
