// Optional host adapters share the current signed-in account. Billing supplies
// confirmed records and localized prices. Paid features enforce access themselves.
(() => {
  'use strict';
  const plans = Object.freeze({
    stats: {name: 'Stats Pro', benefit: 'Expanded workout statistics.', goal: 'Understand my progress', fit: 'Stats Pro adds workout statistics for a closer look at how your training changes over time.'},
    social: {name: 'Social Pro', benefit: 'Additional social features for training with others.', goal: 'Train with others', fit: 'Social Pro focuses on training with other people. Choose it if the social side of training is what you want to expand.'},
    axo: {name: 'Axo Pro', benefit: 'Ask about workouts, technique, and exercise science.', goal: 'Ask a training question', fit: 'Axo Pro is for open-ended questions about your training. Free Axo Quick Help explains how to use the app.'}
  });
  const pending = new Set();
  const escape = text => String(text).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);

  function planState(id) {
    const billing = window.WorkoutBilling;
    const record = billing?.membership(id);
    const end = Date.parse(record?.periodEnd);
    const dated = Number.isFinite(end);
    const active = record?.status === 'active' && dated && end > Date.now();
    const expired = record?.status === 'expired' || (record?.status === 'active' && dated && !active);
    const price = billing?.price(id);
    const available = Boolean(price && window.WorkoutProFeatures?.available(id));
    let label = 'Coming soon', detail = '', action = '';
    if (active) {
      label = 'Active';
      detail = (record.renews ? 'Renews on ' : 'Access until ') + formatDate(end);
      action = 'Manage subscription';
    } else if (expired) {
      label = 'Expired';
      detail = dated ? 'Access ended ' + formatDate(end) : '';
      if (available) action = 'Resubscribe';
    } else if (available) {
      label = 'Available';
      action = 'Subscribe';
    }
    return {active, label, detail, price, action};
  }

  function formatDate(time) {
    return new Intl.DateTimeFormat(undefined, {dateStyle:'medium'}).format(time);
  }

  function button(id, action, html, variant = 'text') {
    return window.WorkoutUI.button({action, html, variant,
      attributes:`data-plan="${id}" ${pending.has(id) ? 'disabled aria-busy="true"' : ''}`});
  }

  function card(id, inDetail = false) {
    const state = planState(id), plan = plans[id];
    return `<article class="subscription-card" data-plan-card="${id}">
      <header>${inDetail ? '' : `<h3>${plan.name}</h3>`}<span>${state.label}</span></header>
      <p>${plan.benefit}</p>${state.price ? `<p>${escape(state.price)}</p>` : ''}
      ${state.detail ? `<p>${state.detail}</p>` : ''}
      ${state.action ? button(id,'subscription-account',state.action,'secondary') : ''}
    </article>`;
  }

  function planGuide(selected) {
    const choices = Object.entries(plans).map(([id, plan]) =>
      `<details${id===selected ? ' open' : ''}><summary>${plan.goal}</summary><p>${plan.fit} <strong>${plan.name} · ${planState(id).label}</strong></p></details>`);
    return `<div class="axo-plan-guide"><p>What would you like to do?</p>${choices.join('')}</div>`;
  }

  function catalogue() {
    return `<div class="subscription-list">${Object.keys(plans).map(id => card(id)).join('')}</div>`;
  }

  function axoLink() {
    const id='axo';
    const ready=planState(id).active && window.WorkoutProFeatures?.available(id);
    return button(id,ready?'open-intelligent-axo':'view-subscription',ready?'Open Axo Pro':'Explore Axo Pro','secondary');
  }

  function feature(id) {
    const state = planState(id);
    const ready = state.active && window.WorkoutProFeatures?.available(id);
    if (id === 'axo') {
      const plan = plans.axo;
      return button(id, ready ? 'open-intelligent-axo' : 'view-subscription',
        `<strong><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C9 5.8 10.2 7 16 8c-5.8 1-7 2.2-8 8-1-5.8-2.2-7-8-8 5.8-1 7-2.2 8-8Z"/></svg>${plan.name}<span aria-hidden="true"> ›</span></strong><small>${plan.benefit}</small>`);
    }
    if (ready) return window.WorkoutProFeatures.render(id);
    if (id === 'social') return '';
    const label = plans[id].name;
    return `<aside class="subscription-card"><header><h3>${label}</h3><span>${state.label}</span></header>
      <p>${plans[id].benefit}</p>${button(id,'view-subscription','See ' + plans[id].name)}</aside>`;
  }

  async function accountAction(id) {
    if (!Object.hasOwn(plans,id) || pending.has(id)) return;
    const state = planState(id), billing = window.WorkoutBilling;
    if (!state.action) return;
    pending.add(id);
    try {
      if (state.active) await billing.manage(id);
      else await billing.purchase(id);
      await billing.refresh();
      return !state.active && planState(id).active;
    } finally {
      pending.delete(id);
    }
  }

  window.WorkoutSubscriptions = Object.freeze({plans, card, catalogue, feature, axoLink, accountAction, planState, planGuide});
})();
