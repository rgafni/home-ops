/* One Money tab computation, from spec/MONEY-RULES.md.
   Every Money screen calls MoneyCompute. Family names, amounts, endings,
   employers and paths live in the encrypted file, not in this code. */
(function (root) {
  'use strict';

  var MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function addDays(iso, n) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    var p = iso.split('-'), y = +p[0], m = +p[1], d = +p[2];
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (d > last) d = last;
    var dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + n);
    return dt.toISOString().slice(0, 10);
  }
  function nextMonth(ym) {
    var p = (ym || '').split('-'), y = +p[0], m = +p[1] + 1;
    if (!y || !m) return ym;
    if (m > 12) { m = 1; y++; }
    return y + '-' + (m < 10 ? '0' : '') + m;
  }
  function monthsIn(from, to) {
    if (!from || !to) return 0;
    var n = 0, d = from.slice(0, 7), end = to.slice(0, 7);
    while (d <= end) { n++; d = nextMonth(d); }
    return n;
  }
  function lastDay(ym) {
    var p = (ym || '').split('-'), y = +p[0], m = +p[1];
    if (!y || !m) return ym;
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  function clipEnd(to) {
    if (!to) return to;
    if (/^\d{4}-\d{2}$/.test(to)) return lastDay(to);
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      var p = to.split('-'), y = +p[0], m = +p[1], d = +p[2];
      var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      if (d > last) return lastDay(to.slice(0, 7));
    }
    return to;
  }
  function monthName(ym, short) {
    var i = +(String(ym || '').slice(5, 7)) - 1;
    return (short ? MONTH_SHORT : MONTH_FULL)[i] || ym;
  }
  function inDates(date, from, to) { return !!date && date >= from && date <= to; }
  function monthOverlaps(ym, from, to) { return ym >= from.slice(0, 7) && ym <= to.slice(0, 7); }

  function emptyPeriod(from, to) {
    return {
      from: from || '', to: to || '', months: 0, complete: false, partial: false,
      feedThrough: '', cameIn: 0, cameInExpected: 0, incomeLines: [],
      wentOutBank: 0, planAmt: 0, wentOut: 0, leftover: 0, overBy: 0,
      refunds: 0, unsorted: 0, cats: {}, byAcct: {}, charges: 0,
      pendingSpend: 0, pendingRefunds: 0, pendingRefundLines: [],
      label: '', cameInLabel: 'Came in', wentOutLabel: 'Went out'
    };
  }

  function formatRange(from, to, opts) {
    opts = opts || {};
    if (!from || !to) return '';
    to = clipEnd(to);
    from = clipEnd(from);
    if (opts.partial && opts.feedThrough && to > opts.feedThrough) to = opts.feedThrough;
    var a = from.slice(0, 7), b = to.slice(0, 7);
    if (opts.partial && opts.feedThrough) {
      var ft = opts.feedThrough;
      var mon = monthName(ft);
      var day = +ft.slice(8, 10);
      return mon + ' so far (to ' + monthName(ft, true) + ' ' + day + ')';
    }
    if (a === b) return monthName(a) + ' ' + a.slice(0, 4);
    if (a.slice(0, 4) === b.slice(0, 4) && monthsIn(from, to) === 2) {
      return monthName(a) + ' and ' + monthName(b) + ' ' + b.slice(0, 4);
    }
    return monthName(a) + ' ' + a.slice(0, 4) + ' to ' + monthName(b) + ' ' + b.slice(0, 4);
  }

  function formatMonth(ym, opts) { return formatRange(ym + '-01', lastDay(ym), opts); }

  function nameMatches(text, rule) {
    if (!rule) return false;
    var t = String(text || '');
    if (typeof rule === 'string') return t.indexOf(rule) !== -1;
    if (rule.match && t.indexOf(rule.match) !== -1) return true;
    return false;
  }

  function isSharedAccount(data, name) {
    if (!name) return false;
    var prot = data && data.protectedAccounts;
    if (prot && prot.length && prot.indexOf(name) !== -1) return false;
    var allow = data && data.sharedAccounts;
    if (!allow || !allow.length) return false;
    return allow.indexOf(name) !== -1;
  }

  function visibleAccounts(data) {
    return ((data && data.accounts) || []).filter(function (a) {
      if (a.protected) return false;
      var prot = data && data.protectedAccounts;
      if (prot && ((a.name && prot.indexOf(a.name) !== -1) || (a.id && prot.indexOf(a.id) !== -1))) return false;
      return isSharedAccount(data, a.name) || isSharedAccount(data, a.id);
    });
  }

  function visibleTx(data) {
    return ((data && data.tx) || []).filter(function (t) {
      if (t.protected) return false;
      if (!t.account) return true;
      return isSharedAccount(data, t.account);
    });
  }

  function partnerCfg(data) {
    var k = (data && data.partnerPay) || null;
    if (!k || k.amount == null || !k.anchor || !k.everyDays) return null;
    return {
      amount: k.amount,
      everyDays: k.everyDays,
      anchor: k.anchor,
      label: k.label || 'Partner pay',
      expectedLabel: k.expectedLabel || 'Partner pay (expected)',
      match: k.match || k.label || null,
      start: k.start || null,
      end: k.end || null
    };
  }

  function paycheckRules(data) {
    return (data && data.paycheckRules) || [];
  }

  function isPaycheck(t, data) {
    if (!t || t.kind !== 'income') return false;
    var rules = paycheckRules(data);
    for (var i = 0; i < rules.length; i++) {
      if (nameMatches(t.name, rules[i]) || nameMatches(t.why, rules[i]) || nameMatches(t.source, rules[i])) return rules[i];
    }
    return null;
  }

  function isPartnerPay(t, cfg) {
    if (!t || t.kind !== 'income' || !cfg) return false;
    if (nameMatches(t.name, cfg.match) || nameMatches(t.name, cfg.label)) return true;
    if (nameMatches(t.source, cfg.match) || nameMatches(t.why, cfg.match)) return true;
    if (t.partnerPay) return true;
    return false;
  }

  function assignedMonth(t, data) {
    var d = t.date || '';
    var ym = d.slice(0, 7);
    var day = +d.slice(8, 10);
    var rule = isPaycheck(t, data);
    var shift = (rule && rule.shiftFromDay != null) ? rule.shiftFromDay : 28;
    if (rule && day >= shift) return nextMonth(ym);
    return ym;
  }

  function partnerPaydays(data, from, to) {
    var cfg = partnerCfg(data);
    if (!cfg) return [];
    var minD = cfg.start || '0000-01-01';
    var maxD = cfg.end || addDays(to, cfg.everyDays * 2);
    var walkBackTo = cfg.start || addDays(from, -cfg.everyDays * 2);
    var d = cfg.anchor;
    var guard = 0;
    while (d > walkBackTo && guard++ < 80) d = addDays(d, -cfg.everyDays);
    if (d < walkBackTo) d = addDays(d, cfg.everyDays);
    var out = [];
    guard = 0;
    while (d <= maxD && guard++ < 80) {
      if (d >= minD) out.push(d);
      d = addDays(d, cfg.everyDays);
    }
    return out;
  }

  function partnerObservedDates(data) {
    var cfg = partnerCfg(data);
    var used = {};
    if (!cfg) return used;
    visibleTx(data).forEach(function (t) {
      if (isPartnerPay(t, cfg)) used[t.date] = true;
    });
    return used;
  }

  function incomeLines(data, from, to, feedThrough) {
    var cfg = partnerCfg(data);
    var lines = [];
    var used = partnerObservedDates(data);
    visibleTx(data).forEach(function (t, i) {
      if (t.kind !== 'income') return;
      if (t.kind === 'transfer') return;
      var ym = assignedMonth(t, data);
      if (!monthOverlaps(ym, from, to)) return;
      var name = t.name;
      if (cfg && isPartnerPay(t, cfg)) name = cfg.label;
      lines.push({
        date: t.date, month: ym, amt: round2(t.amt), name: name,
        account: t.account || '', pending: !!t.pending, expected: false,
        id: t.id || ('inc-' + i)
      });
    });
    if (cfg) {
      var cap = feedThrough || to;
      partnerPaydays(data, from, to).forEach(function (day) {
        if (day > cap) return;
        var ym = day.slice(0, 7);
        if (!monthOverlaps(ym, from, to)) return;
        var hit = false, w = 2, i;
        for (i = -w; i <= w; i++) { if (used[addDays(day, i)]) { hit = true; break; } }
        if (hit) return;
        lines.push({
          date: day, month: ym, amt: round2(cfg.amount), name: cfg.expectedLabel,
          account: '', pending: false, expected: true, id: 'exp-' + day
        });
      });
    }
    lines.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return lines;
  }

  function refundAmt(t) { return Math.abs(Number(t && t.amt) || 0); }

  function period(data, from, to) {
    if (!data) return emptyPeriod(from, to);
    if (!from || !to) {
      if (data.window && data.window[0] && data.window[1]) {
        from = data.window[0];
        to = data.window[1];
      } else {
        return emptyPeriod(from, to);
      }
    }
    to = clipEnd(to);
    var feedThrough = data.feedThrough || (data.window && data.window[1]) || to;
    var incomeFrom = data.incomeFrom || (data.completeWindow && data.completeWindow[0] && data.completeWindow[0].slice(0, 7)) || '9999-99';
    var partial = to > feedThrough || (from.slice(0, 7) === feedThrough.slice(0, 7) && lastDay(from.slice(0, 7)) > feedThrough && to > feedThrough);
    /* A requested month that extends past the last covered date is partial. */
    if (from.slice(0, 7) >= feedThrough.slice(0, 7) && lastDay(from.slice(0, 7)) > feedThrough) {
      if (to > feedThrough) partial = true;
    }
    if (to > feedThrough) {
      to = feedThrough;
      partial = true;
    }
    var n = monthsIn(from, to);
    var complete = !partial && from.slice(0, 7) >= incomeFrom && to <= feedThrough && lastDay(to.slice(0, 7)) <= feedThrough;
    /* lastDay(to) <= feedThrough means the month is fully covered. If to is already month-end and equals feedThrough, complete is ok. */
    if (!partial && from.slice(0, 7) >= incomeFrom && clipEnd(to) <= feedThrough) {
      var monthEnd = lastDay(to.slice(0, 7));
      complete = monthEnd <= feedThrough || to === monthEnd || to >= monthEnd;
      /* If the period end is a mid-month date because the caller passed a full month that we clipped, partial is already set. */
      if (to < monthEnd && to === feedThrough && from.slice(0, 7) === to.slice(0, 7) && from.slice(8, 10) === '01') {
        complete = false;
        partial = true;
      }
    }

    var tx = visibleTx(data);
    var planBills = (data.planBills || []);
    var cats = {};
    var byAcct = {};
    var wentOutBank = 0, refunds = 0, pendingSpend = 0, pendingRefunds = 0, charges = 0;
    var pendingRefundLines = [];

    function addAcct(acct, amt) {
      if (!acct) return;
      byAcct[acct] = round2((byAcct[acct] || 0) + amt);
    }

    tx.forEach(function (t) {
      if (!inDates(t.date, from, to)) return;
      if (t.kind === 'spend') {
        charges += 1;
        wentOutBank += t.amt;
        cats[t.cat || 'Not sorted yet'] = (cats[t.cat || 'Not sorted yet'] || 0) + t.amt;
        addAcct(t.account, t.amt);
        if (t.pending) pendingSpend += t.amt;
      } else if (t.kind === 'refund') {
        var r = refundAmt(t);
        refunds += r;
        wentOutBank -= r;
        if (t.cat && t.cat !== 'Refunds') cats[t.cat] = (cats[t.cat] || 0) - r;
        addAcct(t.account, -r);
        if (t.pending) {
          pendingRefunds += r;
          pendingRefundLines.push({ date: t.date, amt: r, name: t.name, amazon: !!t.amazon, pending: true });
        }
      } else if (t.kind === 'returned' && t.cat && t.amt) {
        var back = refundAmt(t);
        wentOutBank -= back;
        cats[t.cat] = (cats[t.cat] || 0) - back;
        addAcct(t.account, -back);
      }
    });

    wentOutBank = round2(wentOutBank);
    refunds = round2(refunds);
    pendingSpend = round2(pendingSpend);
    pendingRefunds = round2(pendingRefunds);
    var unsorted = round2(cats['Not sorted yet'] || 0);
    delete cats['Not sorted yet'];
    delete cats['Refunds'];
    Object.keys(cats).forEach(function (k) {
      cats[k] = round2(cats[k]);
      if (!(cats[k] > 0)) delete cats[k];
    });

    var planAmt = 0;
    if (complete) {
      planBills.forEach(function (b) { planAmt += (b.monthly || 0) * n; });
    }
    planAmt = round2(planAmt);

    var inc = incomeLines(data, from, to, feedThrough);
    var cameIn = round2(inc.reduce(function (s, x) { return s + x.amt; }, 0));
    var cameInExpected = round2(inc.filter(function (x) { return x.expected; }).reduce(function (s, x) { return s + x.amt; }, 0));
    var wentOut = complete ? round2(wentOutBank + planAmt) : wentOutBank;
    var left = round2(cameIn - wentOut);
    var leftover = complete && left > 0.005 ? left : 0;
    var overBy = complete && left < -0.005 ? round2(-left) : 0;
    var labels = (data && data.labels) || {};

    return {
      from: from, to: to, months: n, complete: complete, partial: partial,
      feedThrough: feedThrough,
      cameIn: cameIn, cameInExpected: cameInExpected, incomeLines: inc,
      wentOutBank: wentOutBank, planAmt: planAmt, wentOut: wentOut,
      leftover: leftover, overBy: overBy, refunds: refunds, unsorted: unsorted,
      cats: cats, byAcct: byAcct, charges: charges,
      pendingSpend: pendingSpend, pendingRefunds: pendingRefunds,
      pendingRefundLines: pendingRefundLines,
      label: formatRange(from, to, { partial: partial, feedThrough: feedThrough }),
      cameInLabel: complete ? (labels.cameIn || 'Came in') : (labels.cameInIncomplete || 'Came in'),
      wentOutLabel: labels.wentOut || 'Went out'
    };
  }

  function parseDueDay(due) {
    if (due == null) return null;
    var m = String(due).match(/(\d+)/);
    return m ? +m[1] : null;
  }

  function planCats(data, P) {
    var cats = {};
    Object.keys(P.cats || {}).forEach(function (k) { cats[k] = P.cats[k]; });
    if (P.complete && P.planAmt) {
      var map = (data && data.planCat) || {};
      (data.planBills || []).forEach(function (b) {
        var c = map[b.name] || b.name;
        var add = (b.monthly || 0) * P.months;
        if (add) cats[c] = round2((cats[c] || 0) + add);
      });
    }
    Object.keys(cats).forEach(function (k) { if (!(cats[k] > 0)) delete cats[k]; });
    return cats;
  }

  function categoryDetail(data, from, to, cat) {
    var P = period(data, from, to);
    var totals = planCats(data, P);
    var total = round2(totals[cat] || (cat === 'Not sorted yet' ? P.unsorted : 0));
    var charges = [];
    visibleTx(data).forEach(function (t) {
      if (!inDates(t.date, P.from, P.to)) return;
      if ((t.kind === 'spend' || t.kind === 'refund' || t.kind === 'returned') && (t.cat || 'Not sorted yet') === cat) {
        charges.push(t);
      }
    });
    return { total: total, charges: charges, from: P.from, to: P.to, label: P.label, period: P };
  }

  function stores(data, from, to) {
    var P = period(data, from, to);
    var m = {};
    visibleTx(data).forEach(function (t) {
      if (!inDates(t.date, P.from, P.to) || !t.name) return;
      if (t.kind === 'spend') m[t.name] = (m[t.name] || 0) + t.amt;
      else if (t.kind === 'refund' || (t.kind === 'returned' && t.amt)) m[t.name] = (m[t.name] || 0) - refundAmt(t);
    });
    Object.keys(m).forEach(function (k) { m[k] = round2(m[k]); if (!m[k]) delete m[k]; });
    return { byStore: m, total: P.wentOutBank, from: P.from, to: P.to, label: P.label, refunds: P.refunds, period: P };
  }

  function earlierCardSpend(data) {
    var cw = data && data.completeWindow;
    if (!cw || !data.window) return 0;
    var start = data.window[0], end = addDays(cw[0], -1);
    var cardNames = {};
    visibleAccounts(data).forEach(function (a) {
      if (a.kind === 'card' && a.status === 'connected') {
        if (a.name) cardNames[a.name] = 1;
        if (a.id) cardNames[a.id] = 1;
      }
    });
    (data.cardAccounts || []).forEach(function (n) { cardNames[n] = 1; });
    var spend = 0, refunds = 0;
    visibleTx(data).forEach(function (t) {
      var acct = t.account || '';
      var ok = !!cardNames[acct];
      if (!ok) return;
      if (t.date < start || t.date > end) return;
      if (t.kind === 'spend') spend += t.amt;
      if (t.kind === 'refund') refunds += refundAmt(t);
    });
    return round2(spend - refunds);
  }

  function bankBalances(data) {
    var rows = [];
    visibleAccounts(data).forEach(function (a) {
      if (a.kind === 'bank' && a.status === 'connected' && a.balance != null) {
        rows.push({ name: a.name, amount: round2(a.balance), available: a.available, note: a.note || '' });
      }
    });
    var total = round2(rows.reduce(function (s, r) { return s + r.amount; }, 0));
    return { cash: rows, cashTotal: total };
  }

  function bills(data) {
    var seen = {}, items = [];
    function add(b, src) {
      if (!b || !b.name) return;
      var k = String(b.name).toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      items.push({
        name: b.name, monthly: b.monthly, due: b.due, paidFrom: b.paidFrom,
        note: b.note, src: src || b.src || 'plan'
      });
    }
    (data && data.planBills || []).forEach(function (b) { add(b, 'plan'); });
    (data && data.chaseRecurring || []).forEach(function (b) { add(b, b.src === 'bank' ? 'bank' : (b.src || 'plan')); });
    var total = round2(items.reduce(function (s, b) { return s + (b.monthly || 0); }, 0));
    var debts = ((data && data.debts) || []).filter(function (x) { return !x.protected; });
    var debtTotal = round2(debts.reduce(function (s, x) { return s + (x.owed || 0); }, 0));
    return { items: items, total: total, debts: debts, debtTotal: debtTotal };
  }

  function decemberCash(data) {
    var feed = bankBalances(data);
    var P = data && data.decPlan;
    var asOf = (P && P.asOf) || (data && data.feedThrough) || '';
    var raw = (P && P.steps) || [];
    var remaining = raw.filter(function (s) {
      if (s.posted) return false;
      if (s.date && asOf && s.date <= asOf) return false;
      return true;
    });
    var running = feed.cashTotal;
    var steps = remaining.map(function (s) {
      running = round2(running + (s.amount || 0));
      return { when: s.when, name: s.name, amount: s.amount, tag: s.tag || '', date: s.date || '', after: running };
    });
    var lows = steps.map(function (s) { return s.after; }).concat([feed.cashTotal]);
    var low = round2(Math.min.apply(null, lows));
    var end = steps.length ? steps[steps.length - 1].after : feed.cashTotal;
    return {
      asOf: asOf,
      asOfLabel: (P && P.asOfLabel) || asOf,
      cash: feed.cash,
      cashTotal: feed.cashTotal,
      paycheck: P && P.paycheck,
      steps: steps,
      low: low,
      end: end,
      fromFeed: true,
      meaning: P && P.meaning,
      options: P && P.options,
      disclaimer: P && P.disclaimer
    };
  }

  function decemberSummary(data) {
    var cash = decemberCash(data);
    var b = bills(data);
    var win = (data && data.window) || [];
    var cardSpend = 0, cardPayments = 0;
    visibleTx(data).forEach(function (t) {
      if (win[0] && t.date < win[0]) return;
      if (win[1] && t.date > win[1]) return;
      var acct = t.account || '';
      var isCard = false;
      visibleAccounts(data).forEach(function (a) {
        if (a.kind === 'card' && (acct === a.name || (a.id && acct === a.id))) isCard = true;
      });
      if (isCard && t.kind === 'spend') cardSpend += t.amt;
      if (isCard && t.kind === 'refund') cardSpend -= refundAmt(t);
      if (t.kind === 'payment') cardPayments += Math.abs(t.amt || 0);
    });
    return {
      cash: cash,
      billsTotal: b.total,
      bills: b,
      cardSpendTotal: round2(cardSpend),
      cardPaymentsTotal: round2(cardPayments),
      paycheck: cash.paycheck
    };
  }

  var MoneyCompute = {
    period: period,
    incomeLines: incomeLines,
    assignedMonth: assignedMonth,
    partnerPaydays: partnerPaydays,
    earlierCardSpend: earlierCardSpend,
    bankBalances: bankBalances,
    decemberCash: decemberCash,
    decemberSummary: decemberSummary,
    categoryDetail: categoryDetail,
    stores: stores,
    bills: bills,
    planCats: planCats,
    formatRange: formatRange,
    formatMonth: formatMonth,
    isSharedAccount: isSharedAccount,
    visibleAccounts: visibleAccounts,
    visibleTx: visibleTx,
    refundAmt: refundAmt,
    addDays: addDays,
    monthsIn: monthsIn,
    lastDay: lastDay,
    nextMonth: nextMonth,
    clipEnd: clipEnd,
    round2: round2
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MoneyCompute;
  root.MoneyCompute = MoneyCompute;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
