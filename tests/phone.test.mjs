import test from 'node:test'
import assert from 'node:assert/strict'
import { isPhone } from '../src/open/device.js'

test('phones and tablets are told apart from computers', () => {
  const phones = ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 360.0', 'Mozilla/5.0 (Linux; Android 15; 23021RAAEG) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Instagram 460.0', 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 Chrome/131.0 Safari/537.36']
  const computers = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36']
  for (const agent of phones) assert.equal(isPhone(agent, false), true, agent)
  for (const agent of computers) assert.equal(isPhone(agent, false), false, agent)
  assert.equal(isPhone(computers[1], true), true, 'an iPad that calls itself a Mac')
})
