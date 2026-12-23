#!/usr/bin/env node
'use strict';
// Offline fixtures for the setup wizard. No workspace, DOM or provider.
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = { BKSecrets:require('../../src/core/secrets') };
require('../src/business-local');
const {plan} = window.BKBusinessLocal;
const bakery = 'I run Roti Pagi, a home bakery in Shah Alam. I sell custom cakes through WhatsApp and Instagram. I need to track deposits, delivery dates and weekly costs.';
const design = 'I run Studio Nuri, a freelance design studio. I create brand identities for small businesses. I need to manage enquiries, quotes, client feedback and invoices.';
const florist = 'I run Petal Club, a flower shop. We sell bouquets online and in our store. I need to track stock, supplier costs and repeat customers.';

test('bakery tracks deposits, delivery slots and weekly costs without fabricating customers', () => {
  const proposal = plan(bakery);
  assert.equal(proposal.name, 'Roti Pagi');
  assert.deepEqual(proposal.profile, {description:bakery, offer:'custom cakes', customers:'', channels:'WhatsApp, Instagram', goal:'track deposits, delivery dates and weekly costs'});
  assert.ok(proposal.crm.stages.includes('Deposit paid'));
  assert.ok(proposal.sheets[0].columns.includes('Delivery date'));
  assert.equal(proposal.sheets[1].title, 'Weekly costs');
  assert.match(proposal.docs[0].text, /\[amount\]/);
  assert.equal(proposal.designs[0].headline, 'Roti Pagi');
  assert.match(proposal.projects[0].tasks.join(' '), /WhatsApp/);
});

test('creative work follows the brief from first quote to feedback and invoicing', () => {
  const proposal = plan(design);
  assert.equal(proposal.name, 'Studio Nuri');
  assert.equal(proposal.profile.offer, 'brand identities');
  assert.equal(proposal.profile.customers, 'small businesses');
  assert.equal(proposal.profile.channels, '');
  assert.ok(proposal.crm.stages.includes('For review'));
  assert.ok(proposal.sheets[0].columns.includes('Invoice number'));
  assert.equal(proposal.docs[1].title, 'Quote template');
  assert.match(proposal.projects[1].tasks.join(' '), /feedback/);
});

test('flower shop uses the retail kit with supplier and repeat-customer details', () => {
  const proposal = plan(florist);
  assert.equal(proposal.name, 'Petal Club');
  assert.equal(proposal.profile.offer, 'bouquets');
  assert.equal(proposal.profile.channels, 'Online, In store');
  assert.ok(proposal.sheets[0].columns.includes('Supplier'));
  assert.ok(proposal.sheets[0].columns.includes('Unit cost'));
  assert.match(proposal.docs[0].text, /stem count/);
  assert.equal(proposal.projects[1].name, 'Repeat customers');
});

test('specific trade clues and owner names take precedence over generic shop words', () => {
  const cases = [
    ['My business is called Sunny Photography. I photograph weddings in KL.', 'Sunny Photography', 'Shoots and payments'],
    ['I run a nail salon called Gloss Room in Melaka.', 'Gloss Room', 'Bookings and deposits'],
    ['I teach English to teens.', 'Tutoring', 'Attendance and fees'],
    ['I own Jam Café. We sell cakes and drinks.', 'Jam Café', 'Menu costs and prices'],
    ['We run Kain Kita, an online store selling scarves.', 'Kain Kita', 'Stock and supplier costs'],
    ['Saya menjalankan Kedai Kopi Seri di Johor.', 'Kedai Kopi Seri', 'Menu costs and prices'],
    ['Nama bisnes saya ialah Rasa. Saya jual kek di rumah melalui WhatsApp.', 'Rasa', 'Orders and deposits'],
    ['My business is called Tunas & Co. I need to send invoices.', 'Tunas & Co', 'Quotes and invoices']
  ];
  for (const [input, name, sheet] of cases) {
    const result = plan(input);
    assert.equal(result.name, name, input);
    assert.equal(result.sheets[0].title, sheet, input);
  }
});

test('owner opt-outs remove only the requested tools', () => {
  const a = plan(bakery + ' No CRM or designs please, I need a sheet.');
  assert.equal(a.crm, null);
  assert.equal(a.designs.length, 0);
  assert.ok(a.sheets.length);
  const b = plan(florist + ' Skip sheets, documents and tasks.');
  assert.deepEqual([b.sheets, b.docs, b.projects], [[], [], []]);
  assert.ok(b.crm);
  assert.equal(b.designs.length, 1);
  const c = plan('Saya jual kek. Tak perlu CRM dan reka bentuk. Saya nak pantau kos.');
  assert.equal(c.crm, null);
  assert.equal(c.designs.length, 0);
  assert.equal(c.sheets[1].title, 'Weekly costs');
});

test('generic plans leave unknowns empty and adjust to priorities', () => {
  const description = 'New venture.';
  const generic = plan(description);
  assert.deepEqual(generic.profile, {description, offer:'', customers:'', channels:'', goal:''});
  assert.equal(generic.designs.length, 0);
  assert.equal(generic.sheets.length, 1);
  assert.equal(generic.projects.length, 1);
  assert.equal(plan('I need to track expenses.').sheets[0].title, 'Weekly costs');
  assert.equal(plan('I need stock and supplier costs.').sheets[0].title, 'Stock and supplier costs');
  assert.equal(plan('I need a poster for my promotion.').designs.length, 1);
});

test('proposals are deterministic, independent, redacted and bounded', () => {
  const a = plan(bakery), b = plan(bakery);
  assert.deepEqual(a, b);
  a.projects[0].tasks.pop();
  a.crm.stages.push('New');
  assert.deepEqual(plan(bakery), b);
  const key = 'sk-' + 'x'.repeat(30);
  const source = 'I run a cafe. I sell ' + key + ' ' + 'x'.repeat(400) + '. I need marketing, customer feedback, payments, stock and quotes.';
  const proposal = plan(source);
  assert.ok(!JSON.stringify(proposal).includes(key));
  assert.ok(proposal.profile.offer.length <= 240);
  assert.ok(proposal.designs[0].subtitle.length <= 160);
  assert.ok(proposal.sheets.length <= 2 && proposal.docs.length <= 2);
  assert.ok(proposal.projects.length <= 2);
  assert.ok(proposal.projects.every(({tasks}) => tasks.length >= 3 && tasks.length <= 4));
});
