import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { console };
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync('js/ui.js', 'utf8'), sandbox);
const UI = sandbox.WishSplitUI;

// Plafond strict 10,00 € et virgule française
assert.equal(UI.parsePrice('6,50'), 6.5);
assert.equal(UI.parsePrice('10,00'), 10);
assert.equal(UI.parsePrice('0,01'), 0.01);
for (const bad of ['0', '-5', '10,01', '15', '0,001', 'abc', '', null]) {
  assert.equal(UI.parsePrice(bad), null, `prix invalide accepté : ${bad}`);
}

// URLs et rendu d'argent
assert.equal(UI.safeUrl('https://shop.example/art'), 'https://shop.example/art');
assert.equal(UI.safeUrl('javascript:alert(1)'), null);
assert.equal(UI.safeUrl('ftp://x'), null);
assert.match(UI.formatEuro(3.5), /3,50/);

// Anti-spoiler : un bénéficiaire ne doit jamais voir l'état de réservation
const own = { beneficiary_id: 'A', is_spoiler_hidden: true, is_reserved: true, topup_paid: true };
const other = { beneficiary_id: 'B', is_spoiler_hidden: false, is_reserved: true };
assert.equal(UI.canShowReservation(own, 'A'), false);
assert.equal(UI.canShowReservation({ beneficiary_id: 'A', is_spoiler_hidden: true, is_reserved: false }, 'A'), false);
assert.equal(UI.canShowReservation({ beneficiary_id: 'B', is_spoiler_hidden: true, is_reserved: false }, 'A'), false);
assert.equal(UI.canShowReservation(other, 'A'), true);

// Total engagé = somme(prix + complément) = N × 10,00 €
assert.equal(UI.computeTotal([
  { price: 6.5, topup_amount: 3.5 },
  { price: 10, topup_amount: 0 },
  { price: 4.2, topup_amount: 5.8 }
]), 30);
assert.equal(UI.daysUntil('2026-12-25', Date.parse('2026-12-30T12:00:00Z')), -5);
assert.equal(UI.daysUntil('2027-01-05', Date.parse('2026-12-30T12:00:00Z')), 6);

// Une seule réservation active par personne, sans jamais se baser sur ses propres cadeaux
const list = [
  { beneficiary_id: 'B', is_spoiler_hidden: false, is_reserved: true, reserved_by_id: 'A' },
  { beneficiary_id: 'A', is_spoiler_hidden: true, is_reserved: false, reserved_by_id: 'B' }
];
assert.equal(UI.hasActiveReservation(list, 'A'), true);
assert.equal(UI.hasActiveReservation(list, 'B'), false);
assert.equal(UI.hasActiveReservation([{ beneficiary_id: 'A', is_spoiler_hidden: true, is_reserved: true, reserved_by_id: 'B' }], 'B'), false);
assert.equal(UI.hasActiveReservation(list, null), false);

console.log('OK — smoke tests WishSplitUI');
