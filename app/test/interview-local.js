#!/usr/bin/env node
'use strict';
// Run with node --test app/test/interview-local.js. No DOM or provider.
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {BKSecrets:require('../../src/core/secrets')};
require('../src/business-local');
require('../src/business-plan');
require('../src/interview-local');
const {next, description, plan} = window.BKInterviewLocal;
const answers = values => Object.entries(values).map(([topic, answer]) => ({topic, answer}));
const preview = draft => window.BKBusinessPlan.validate(plan(draft), description(draft));

test('five or fewer turns, including skipped answers, with no guessed details', () => {
  const draft = {answers:[]};
  for (const topic of ['offer','customers','channels','goal','workflow']) {
    const step = next(draft);
    assert.equal(step.topic, topic);
    assert.deepEqual(next(draft), step);
    draft.answers.push({...step, answer:''});
  }
  assert.equal(next(draft), null);
  assert.equal(description(draft), '');
  assert.deepEqual(plan(draft).profile, {description:'', offer:'', customers:'', channels:'', goal:''});
});

test('answers and real website cues skip known questions, including an earlier stated goal', () => {
  const draft = {websiteText:'We make custom cakes for families in Shah Alam. Order via WhatsApp.'};
  assert.equal(next(draft).topic, 'goal');
  assert.ok(next(draft).suggestions.includes('Track deposits and balances'));
  assert.equal(preview(draft).profile.customers, 'families in Shah Alam');
  draft.answers = answers({goal:'Track deposits.'});
  assert.match(next(draft).question, /payment/);
  assert.equal(next({answers:answers({offer:'I sell bouquets for offices via Instagram. I need to track supplier costs.'})}).topic, 'workflow');
  assert.equal(next({websiteText:'Graphic design for SMEs. Email us.'}).topic, 'goal');
  assert.equal(next({websiteText:'Home bakery • Cakes • WhatsApp'}).topic, 'customers');
  assert.equal(next({websiteText:'Welcome to our website. Contact us for a quote.'}).topic, 'offer');
  assert.equal(next({answers:answers({offer:'Brand identities',customers:'Online shops'})}).topic, 'channels');
});

test('the complete owner profile wins over the excerpt and preserves bakery templates', () => {
  const fields = {offer:'Custom cakes', customers:'Offices and families', channels:'Instagram DMs', goal:'Track deposits, dates and weekly costs'};
  const draft = {name:'Roti & Co. (KL)', websiteText:'We sell pastries through WhatsApp.', answers:answers({...fields, workflow:'Enquiry → Deposit paid → Delivered'})};
  const before = structuredClone(draft);
  const result = preview(draft);
  assert.equal(next(draft), null);
  assert.equal(result.name, draft.name);
  assert.deepEqual(result.profile, {...fields, description:description(draft)});
  assert.deepEqual(result.crm.stages, ['Enquiry','Deposit paid','Delivered']);
  assert.equal(result.crm.title, 'Bakery orders');
  assert.ok(result.sheets.some(s => s.title === 'Weekly costs'));
  assert.equal(result.designs[0].headline, draft.name);
  assert.deepEqual(draft, before);
});

test('stage lists override only the stages, never exclusions or invalid labels', () => {
  const local = workflow => preview({answers:answers({offer:'Brand identities', workflow})}).crm;
  const fallback = local('');
  for (const workflow of ['New -> Sent -> Paid','New, Sent, Paid','Stages: New, then Sent, then Paid','1. New 2. Sent 3. Paid']) {
    assert.deepEqual(local(workflow), {...fallback, stages:['New','Sent','Paid']}, workflow);
  }
  for (const bad of ['Track feedback, deadlines and edits','New → New','New → =total','Deposit amount, due date, balance','1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9']) {
    assert.deepEqual(local(bad), fallback, bad);
  }
  assert.equal(preview({answers:answers({goal:'No CRM, please.',workflow:'New → Won'})}).crm, null);
  const early = {answers:answers({offer:'Graphic design',customers:'Cafés',channels:'Referrals',goal:'CRM stages: New → Sent → Won'})};
  assert.equal(next(early), null);
  assert.deepEqual(preview(early).crm.stages, ['New','Sent','Won']);
});

test('handoff contains only approved, bounded, plain text with secrets and URLs removed', () => {
  const secret = 'sk-' + 'z'.repeat(32);
  const draft = {name:'A'.repeat(100), website:'https://private.invalid', websiteText:'We teach English at https://tutors.example/ or tutors.my/classes 127.0.0.1:444/local ' + secret + ' ' + 'h'.repeat(950),
    answers:[{topic:'offer', question:'Do not copy this question', label:'Unused', answer:'Lessons at www.example.net ' + 'x'.repeat(280)},
      {topic:'goal', answer:'Track invoices'}, {topic:'channels', answer:''}]};
  const text = description(draft);
  assert.ok(text.length <= 3000);
  assert.doesNotMatch(text, /private|example|tutors|127\.0|sk-|Unused|question|Channels/);
  assert.match(text, /We teach English/);
  assert.match(text, /Track invoices/);
  assert.doesNotMatch(text, /A{81}|x{241}|h{901}/);
  assert.equal(preview(draft).name.length, 80);
});

test('suggested answers stay short and produce valid workbenches across trades', () => {
  for (const name of ['Roti Pagi','Bulan Photography','Lily Design Studio','ABC Tuition','Petal Florist','Jam Café','Kiki Salon','Maju Boutique','Other']) {
    const draft = {name,answers:[]};
    for (let count=0; count<5; count++) {
      const step = next(draft);
      if (!step) break;
      assert.ok(step.label && step.question.endsWith('?') && step.question.length < 100);
      assert.ok(step.suggestions.length >= 3 && step.suggestions.length <= 4);
      assert.equal(new Set(step.suggestions).size, step.suggestions.length);
      assert.ok(step.suggestions.every(x => x && x.length < 42));
      if (step.topic === 'workflow') {
        for (const answer of step.suggestions) {
          const proposal = preview({...draft,answers:[...draft.answers, {...step, answer}]});
          assert.deepEqual(proposal.crm.stages, answer.split(' → '));
        }
      }
      draft.answers.push({...step, answer:step.suggestions[0]});
    }
    assert.equal(draft.answers.at(-1).topic, 'workflow', name);
    assert.equal(next(draft), null);
  }
});
