/**
 * Every piece of interface text lives in this one file.
 * To add isiZulu, Sesotho or another language, copy this object, translate the strings,
 * and pass the new object where `S` is used. Numbers, dates and rand amounts are formatted separately.
 */
export const strings = {
  locale: 'en-ZA',

  app: {
    name: 'FreshFirst',
    tagline: 'Sell it before you lose it.',
    demoFooter: 'FreshFirst prototype · Your data stays on this device.',
  },

  nav: {
    today: 'Today',
    sell: 'Sell',
    add: 'Add',
    count: 'Count',
    more: 'More',
  },

  a11y: {
    close: 'Close',
    decrease: 'Decrease',
    increase: 'Increase',
    moreActions: (product: string, qty: string) => `More actions for ${product}, ${qty} left`,
    openMenu: 'Open menu',
    status: (status: string) => `Status: ${status}`,
    sampleBadge: 'Sample data',
    moneyAtRisk: 'Money at risk',
    moneySaved: 'Money saved',
  },

  units: {
    kg: { one: 'kg', many: 'kg', label: 'Kilogram (kg)', fieldLabel: 'kg' },
    g: { one: 'g', many: 'g', label: 'Gram (g)', fieldLabel: 'g' },
    L: { one: 'L', many: 'L', label: 'Litre (L)', fieldLabel: 'L' },
    loaf: { one: 'loaf', many: 'loaves', label: 'Loaf', fieldLabel: 'loaves' },
    bunch: { one: 'bunch', many: 'bunches', label: 'Bunch', fieldLabel: 'bunches' },
    each: { one: 'item', many: 'items', label: 'Each (item)', fieldLabel: 'items' },
    packet: { one: 'packet', many: 'packets', label: 'Packet', fieldLabel: 'packets' },
  },

  days: {
    one: '1 day',
    many: (count: number) => `${count} days`,
  },

  common: {
    sample: 'Sample',
    close: 'Close',
    cancel: 'Cancel',
    done: 'Done',
    estimate: 'Estimate',
    today: 'Today',
    tomorrow: 'Tomorrow',
    noThanks: 'Not now',
  },

  status: {
    act: 'Act now',
    watch: 'Watch',
    ok: 'OK',
  },

  expiry: {
    best_before: 'Best-before',
    use_by: 'Use-by',
    estimatedBestBefore: 'Estimated best-before',
    estimatedUseBy: 'Estimated use-by',
    passed: (label: string, date: string, days: string) => `${label} passed ${date} (${days} ago)`,
    dueToday: (label: string, date: string) => `${label} today, ${date} · last selling day`,
    dueFuture: (label: string, date: string, days: string) => `${label} ${date} · ${days} left`,
    sellingDaysLeft: (days: string) => `${days} left (including today)`,
  },

  rate: {
    fromSales: (rate: string, days: number) => `Average ${rate}/day over ${days} sales ${days === 1 ? 'day' : 'days'}`,
    zeroIncluded: (days: number) => `${days} zero-sale ${days === 1 ? 'day' : 'days'} included`,
    soldOutSkipped: (days: number) => `${days} sold-out ${days === 1 ? 'day' : 'days'} skipped`,
    estimateNoHistory: (rate: string) => `Estimate: ${rate}/day · no sales history yet`,
    estimateShort: (rate: string, days: number) => `Estimate: ${rate}/day · only ${days} sales ${days === 1 ? 'day' : 'days'} so far`,
  },

  reason: {
    atRisk: (p: { have: string; likely: string; days: string; risk: string; verb: string }) =>
      `You have ${p.have}, you will likely sell ${p.likely} in ${p.days}, so ${p.risk} ${p.verb} at risk.`,
    atRiskEarlier: (p: {
      have: string;
      likely: string;
      days: string;
      earlier: string;
      earlierVerb: string;
      risk: string;
      verb: string;
    }) =>
      `Together with earlier batches, you have ${p.have}, you will likely sell ${p.likely} in ${p.days}, and ${p.earlier} from earlier batches ${p.earlierVerb} already at risk. So ${p.risk} more ${p.verb} at risk.`,
    ok: (p: { have: string; rate: string; capacity: string; days: string }) =>
      `You have ${p.have}. At ${p.rate} a day you can sell about ${p.capacity} in ${p.days}, so nothing is at risk.`,
    lastDay: (p: { have: string; verb: string }) =>
      `Best-before has passed. You have ${p.have} with no selling days left, so all ${p.have} ${p.verb} at risk.`,
    expiredUseBy: 'Use-by date passed. This food is not safe to sell or donate. Dispose of it safely.',
    spoiled: 'You marked this batch spoiled or unsafe. It must not be sold or donated. Dispose of it safely.',
  },

  actions: {
    checkFirst: 'Check condition first',
    applyDiscount: (percent: number) => `Apply ${percent}% discount`,
    makeBundle: (minQty: number, percent: number) => `Bundle ${minQty}+ at ${percent}% off`,
    offerBuyer: 'Offer to a nearby buyer',
    moveFront: 'Move to front',
    donate: 'Donate surplus',
    dispose: 'Dispose safely',
    suggested: 'Suggested next step',
    tabs: {
      discount: 'Discount',
      bundle: 'Bundle',
      nearby: 'Nearby buyer',
      move_front: 'Front',
      donate: 'Donate',
    },
  },

  offer: {
    liveDiscount: (percent: number, price: string, unit: string) => `Offer live: ${percent}% off · ${price} per ${unit}`,
    liveBundle: (percent: number, price: string, minQty: number) =>
      `Bundle live: ${minQty}+ for ${price} each · ${percent}% off`,
    advertise: 'Advertise',
    advertiseAria: (product: string) => `Open a WhatsApp message for the ${product} offer`,
    movedBadge: 'At the front today',
  },

  today: {
    sampleTitle: 'You are looking at sample data',
    sampleBody: 'Tomatoes, bread, milk and spinach are examples. Start fresh before you add your own stock.',
    startFresh: 'Start fresh',
    moneyAtRisk: 'Money at risk',
    moneyAtRiskCaption: (count: number) => `${count} ${count === 1 ? 'batch needs' : 'batches need'} action`,
    moneySaved: 'Money saved',
    moneySavedHint: 'Only discounted units actually sold',
    listTitle: 'Stock by risk',
    listSubtitle: 'Highest money at risk comes first.',
    atRiskLabel: 'At risk',
    okBadge: 'No money at risk',
    emptyTitle: 'No stock yet',
    emptyBody: 'Add a batch to see which stock needs action first.',
    emptyAdd: 'Add your first batch',
    emptySample: 'Load sample data',
    addStock: 'Add stock',
    forecastBasis: 'Forecast basis',
  },

  sell: {
    title: 'Sell stock',
    subtitle: 'Tap once to record a sale. Oldest expiry sells first.',
    soldToday: (amount: string) => `Sold today: ${amount}`,
    ready: (qty: string) => `${qty} ready to sell`,
    noSafeStock: 'No safe stock to sell',
    blockedWarning: (qty: string) => `${qty} expired or unsafe — not for sale. Dispose on Today.`,
    needsCheckWarning: (qty: string) => `${qty} past best-before needs a condition check on Today.`,
    offerLive: 'Offer live',
    nextToSell: (expiry: string) => `Next to sell: ${expiry}`,
    sellQty: (qty: string) => `Sell ${qty}`,
    otherAmount: 'Other amount',
    emptyTitle: 'Nothing to sell yet',
    emptyBody: 'Add a batch first. Then it will show here with one-tap sale buttons.',
    emptyAdd: 'Add stock',
  },

  sellOther: {
    title: (product: string) => `Sell ${product}`,
    label: (unit: string) => `How many ${unit}?`,
    available: (qty: string) => `Ready to sell: ${qty}`,
    submit: 'Record sale',
    invalid: (available: string) => `Enter an amount more than 0 and up to ${available}.`,
  },

  count: {
    title: 'End-of-day count',
    subtitle: 'Type what is left on the shelf. Leave a product blank when the book stock is correct.',
    helper: 'A shortage is recorded as waste, not as a sale. A surplus is added to the latest-expiry batch.',
    bookStock: (qty: string) => `Book stock: ${qty}`,
    yourCount: 'Your count',
    noChange: 'No change',
    less: (qty: string) => `−${qty} → recorded as waste`,
    more: (qty: string) => `+${qty} → added to the latest-expiry batch`,
    matches: 'Matches book stock',
    save: 'Save count',
    lastSaved: (time: string) => `Last count saved at ${time}.`,
    emptyTitle: 'Nothing to count',
    emptyBody: 'There is no stock on the shelf to count.',
    emptyAdd: 'Add stock',
    invalid: (product: string) => `Enter a valid count for ${product}, or leave it blank.`,
    saved: 'Count saved.',
    savedShortage: (product: string, qty: string) => `${product}: ${qty} shortage recorded as waste.`,
    savedSurplus: (product: string, qty: string) => `${product}: +${qty} added to the latest batch.`,
    savedClear: 'so today is marked as sold out.',
  },

  add: {
    title: 'Add stock',
    subtitle: 'One delivery at a time. A batch is stock with the same product and date.',
    productSection: 'What did you get?',
    newProduct: 'New product',
    productName: 'Product name',
    namePlaceholder: 'e.g. Carrots',
    unitLabel: 'How do you sell it?',
    qtySection: 'How much?',
    qtyLabel: (unit: string) => `Quantity (${unit})`,
    costLabel: (unit: string) => `Cost per ${unit} (R)`,
    priceLabel: (unit: string) => `Selling price per ${unit} (R)`,
    belowCostHint: (cost: string, unit: string) =>
      `Heads up: the selling price is below your cost of ${cost} per ${unit}.`,
    datesSection: 'Dates and safety',
    dateReceived: 'Date received',
    dateOnPack: 'What do you have?',
    printedDate: 'Printed date',
    shelfLife: 'Shelf life (loose produce)',
    dateTypeLabel: 'That date is a',
    bestBefore: 'Best-before',
    useBy: 'Use-by',
    bestBeforeHelp: 'Best-before is about quality. After a good check, it can still be sold or donated.',
    useByHelp: 'Use-by is about safety. Never sell or donate food after this date.',
    printedDateLabel: (label: string) => `${label} date`,
    shelfLifeLabel: 'Shelf life from delivery (days)',
    shelfLifeHelp: 'The date is estimated from the date received.',
    shelfLifePreview: (label: string, date: string) => `${label}: ${date}`,
    estimateSection: 'Your sales estimate',
    estimateLabel: (unit: string) => `How many ${unit} do you expect to sell per day?`,
    estimateNewHelp: 'This is a new product. The forecast uses your estimate and labels it “Estimate” until you have 3 days of sales.',
    estimateShortHelp: 'Under 3 days of sales history. The forecast uses your estimate and labels it “Estimate”.',
    submit: 'Add batch',
    errorTitle: 'Please check these first:',
    errors: {
      product_not_found: 'Choose a product from the list.',
      product_name_required: 'Type a name for the new product.',
      duplicate_product: 'That product already exists. Choose it above instead.',
      unit_required: 'Choose how you sell it.',
      estimate_required: 'Enter your sales estimate per day.',
      estimate_invalid: 'Your sales estimate must be more than 0.',
      qty_invalid: 'Quantity must be more than 0.',
      cost_invalid: 'Cost must be 0 or more.',
      price_invalid: 'Selling price must be more than 0.',
      date_received_invalid: 'Date received cannot be in the future.',
      expiry_required: 'Choose the printed date.',
      expiry_before_received: 'The printed date cannot be before the date received.',
      shelf_life_invalid: 'Shelf life must be a whole number of days, 1 or more.',
    } as Record<string, string>,
  },

  check: {
    title: 'Check the food first',
    subtitle: (product: string, qty: string) => `${product} · ${qty} left`,
    instruction: 'Look, smell and feel it. Is it still good to sell or share?',
    why: 'A quick check is needed before a discount or donation.',
    goodTitle: 'Looks good',
    goodBody: 'Colour, smell and texture are normal.',
    spoiledTitle: 'Spoiled or unsafe',
    spoiledBody: 'Mould, bad smell, leaking or a damaged pack.',
    safeNote: 'If you are not sure, do not sell it or give it away.',
  },

  actionSheet: {
    title: 'Next step',
    subtitle: (product: string, qty: string) => `${product} · ${qty} left`,
    checkedGood: 'Checked: looks good',
    otherActions: 'Other safe actions',
    wasteLink: 'Spoiled or damaged? Record waste instead',
    discountTitle: 'Choose a discount',
    discountBody: 'Step the discount up as the date gets closer. The suggested step is marked.',
    bundleTitle: 'Choose a bundle discount',
    bundleBody: 'The bundle price applies when 2 or more are bought from this batch.',
    normalPrice: (price: string, unit: string) => `Normal price: ${price} per ${unit}`,
    newPrice: (price: string, unit: string) => `New price: ${price} per ${unit}`,
    customerSaves: (amount: string, unit: string) => `Customer saves ${amount} per ${unit}.`,
    suggestedTag: 'Suggested',
    belowCostTitle: 'This price is below cost',
    belowCostBody: (cost: string, unit: string, price: string, loss: string) =>
      `Your cost is ${cost} per ${unit}. At ${price} you lose ${loss} on each ${unit} sold.`,
    belowCostAck: 'I understand. Apply this below-cost price.',
    applyDiscount: (percent: number) => `Apply ${percent}% discount`,
    applyBelowCostDiscount: (percent: number) => `Apply ${percent}% discount anyway`,
    applyBundle: (percent: number) => `Apply bundle (${percent}% off)`,
    applyBelowCostBundle: (percent: number) => `Apply bundle anyway (${percent}% off)`,
    donateTitle: 'Donate the surplus',
    donateBody: 'Give away stock you will likely not sell. A donation is not a sale and adds nothing to money saved.',
    donateQty: 'Amount to give away',
    donateMoreThanRisk: 'This is more than the forecast surplus. That is okay, but check that you still have enough to sell.',
    donateSubmit: (qty: string) => `Record donation of ${qty}`,
    nearbyTitle: 'Offer to a nearby buyer',
    nearbyBody: 'Send a short WhatsApp message to a regular buyer, neighbour or another trader. They can collect today.',
    nearbyPrice: (price: string, unit: string) => `Current price for this batch: ${price} per ${unit}.`,
    nearbySubmit: 'Create WhatsApp message',
    moveTitle: 'Move to front',
    moveBody: 'Put this batch at the front of your shelf or display. It sells first because it expires first.',
    moveAlready: 'You already marked this batch as moved to front today.',
    moveSubmit: 'Mark as moved to front',
  },

  dispose: {
    title: 'Dispose safely',
    subtitle: (product: string, qty: string) => `${product} · ${qty}`,
    expired: (label: string, date: string) =>
      `${label} passed on ${date}. This food is not safe to sell or donate.`,
    spoiled: 'You marked this batch as spoiled or unsafe. It must not be sold or donated.',
    body: 'Keep it away from stock for sale. Record it as waste so your books match.',
    submit: (qty: string) => `Dispose ${qty} as waste`,
  },

  waste: {
    title: 'Record waste',
    subtitle: (product: string, qty: string) => `${product} · ${qty} left`,
    instruction: 'Use this for spoilage, damage or food you threw away. Waste is not a sale and adds nothing to money saved.',
    reasonLabel: 'What happened?',
    qtyLabel: (unit: string) => `How many ${unit}?`,
    spoiledNote: 'The rest of this batch will be marked spoiled and blocked from sale.',
    tooMuch: (available: string) => `You can record up to ${available}.`,
    submit: (qty: string) => `Record ${qty} as waste`,
    reasons: {
      spoiled: 'Spoiled',
      damaged: 'Damaged',
      expired: 'Expired',
      count: 'End-of-day count',
      other: 'Other',
    },
  },

  message: {
    title: 'WhatsApp message',
    subtitle: 'Review the message. Change any words you like, then copy or share it.',
    customer: 'Customer special',
    buyer: 'Nearby buyer',
    editLabel: 'Message to send',
    offlineNote: 'You are offline. Copy the message now and send it when you have signal.',
    share: 'Share on WhatsApp',
    openWhatsApp: 'Open WhatsApp',
    copy: 'Copy message',
    copied: 'Copied ✓',
    safetyNote: 'Only safe, checked stock can be advertised.',
    // Customer advert: short, friendly and ready to paste into WhatsApp.
    customerTemplate: (p: {
      emoji: string;
      product: string;
      qty: string;
      priceLine: string;
      dateLine: string;
    }) => `${p.emoji} ${p.product}: ${p.qty} available now.\n${p.priceLine}\n${p.dateLine}\nReply to this message to collect.`,
    // Buyer offer: a direct message to a neighbour, regular buyer or another trader.
    buyerTemplate: (p: { product: string; qty: string; priceLine: string; dateLine: string }) =>
      `Hi! I have ${p.qty} of ${p.product} that I need to move today.\n${p.priceLine}\n${p.dateLine}\nCan you collect today? Reply if you are interested.`,
    discountLine: (normal: string, now: string, unit: string, percent: number) =>
      `Was ${normal} per ${unit}. Now ${now} per ${unit} (${percent}% off).`,
    bundleLine: (normal: string, now: string, unit: string, percent: number, minQty: number) =>
      `Bundle: ${minQty} or more for ${now} each (${percent}% off). Normal price ${normal} each.`,
    regularLine: (price: string, unit: string) => `Price: ${price} per ${unit}.`,
    dateLine: (label: string, date: string) => `${label}: ${date}.`,
    dateToday: (label: string, date: string) => `${label}: today, ${date}.`,
    datePassedGood: (label: string, date: string) => `${label} was ${date}. I checked it today and it is still good.`,
  },

  more: {
    title: 'More',
    offlineReady: 'Offline ready',
    offlineBody: 'FreshFirst works without signal. Your data stays on this device.',
    online: 'Online now. The app is saved for offline use.',
    offline: 'You are offline. Everything still works.',
    install: 'Install app',
    installed: 'App installed',
    installHint: 'Not ready to install here. Use your browser menu and choose “Add to Home screen”.',
    savedLocally: 'Saved on this device only. There is no login and no cloud account.',
    demoTitle: 'Sample data',
    demoActive: 'Example stock is loaded',
    demoBody: 'Tomatoes, bread, milk and spinach are examples. Start fresh before using your own stock.',
    startFresh: 'Erase and start fresh',
    confirmStartTitle: 'Erase all data and start fresh?',
    confirmStartBody: 'This removes the sample data and anything you added on this device. It cannot be undone.',
    confirmErase: 'Yes, start fresh',
    yourDataTitle: 'Your data',
    yourDataBody: 'Everything is saved on this device only.',
    eraseAll: 'Erase all data',
    confirmEraseTitle: 'Erase all data?',
    confirmEraseBody: 'This removes all stock, sales, waste and donations on this device. It cannot be undone.',
    confirmEraseButton: 'Yes, erase everything',
    loadSample: 'Load sample data',
    activityTitle: 'Today at a glance',
    salesToday: 'Sales',
    wasteToday: 'Waste',
    donationsToday: 'Donated',
    moneySavedToday: 'Money saved today',
    noActivity: 'No sales, waste or donations recorded today yet.',
    saleLine: (qty: string, product: string, total: string) => `Sold ${qty} ${product} for ${total}`,
    donationLine: (qty: string, product: string) => `Donated ${qty} ${product}`,
    wasteLine: (qty: string, product: string, reason: string) => `Waste: ${qty} ${product} (${reason})`,
    helpTitle: 'How the forecast works',
    help: [
      'Daily average = units sold per day over your last 7 sales days. Days with zero sales count. Sold-out days do not.',
      'With under 3 days of history, FreshFirst uses your own estimate and labels it “Estimate”.',
      'Days left include today. Batches are checked first-expiry, first-out.',
      'Use-by dates are about safety. Best-before dates are about quality: after a good check, best-before food can still be sold or donated at a lower price.',
      'Expired use-by or spoiled food is never offered for sale or donation. It is marked for disposal.',
      'Money saved counts only discount or bundle units that were actually sold.',
    ],
  },

  toasts: {
    batchAdded: (product: string, qty: string) => `${product}: ${qty} added.`,
    conditionGood: 'Marked as good. Pick the next step.',
    conditionSpoiled: 'Marked spoiled. Keep it out of sales.',
    discountApplied: (percent: number, price: string, unit: string) => `${percent}% discount applied: ${price} per ${unit}.`,
    bundleApplied: (percent: number, price: string, unit: string) =>
      `Bundle applied: 2 or more for ${price} each (${percent}% off per ${unit}).`,
    movedFront: 'Saved. Put this batch at the front of your display.',
    donationRecorded: (qty: string) => `Donation recorded: ${qty} given away.`,
    disposed: (qty: string) => `Recorded as waste: ${qty}. It was not sold.`,
    wasteRecorded: (qty: string) => `Waste recorded: ${qty}. Not a sale.`,
    sold: (qty: string, total: string) => `Sold ${qty} for ${total}.`,
    soldSaved: (qty: string, total: string, saved: string) => `Sold ${qty} for ${total}. You saved ${saved}.`,
    sampleLoaded: 'Sample data loaded. Explore freely.',
    freshStarted: 'Sample data cleared. You are starting fresh.',
    dataErased: 'All data erased. You are starting fresh.',
    copyFailed: 'Could not copy. Select the text and copy it yourself.',
    storageBlocked: 'This browser blocked saving. Your changes may be lost when you close the app.',
  },
};

export type Strings = typeof strings;
