export type Language = 'en' | 'fa';

export interface Translations {
  // Brand & Nav
  brandName: string;
  brandTagline: string;
  tabOverview: string;
  tabLedger: string;
  tabAnalytics: string;
  tabAccounts: string;
  tabDebts: string;
  tabBudgets: string;
  navMore: string;
  navDebtsShort: string;
  navAdd: string;
  quickEntryBtn: string;
  quickEntryShortcut: string;

  // Header & Controls
  languageSwitch: string;
  refreshTooltip: string;
  periodLabel: string;
  liquidNetWorthBadge: string;
  range7d: string;
  range30d: string;
  rangeMonth: string;
  range1y: string;
  rangeAll: string;
  range7dLabel: string;
  range30dLabel: string;
  range1yLabel: string;
  rangeAllLabel: string;
  prevMonth: string;
  nextMonth: string;

  // KPIs
  liquidNetWorth: string;
  liquidNetWorthDesc: string;
  totalAssets: string;
  totalLiabilities: string;
  monthlyInflow: string;
  monthlyInflowDesc: string;
  monthlyOutflow: string;
  monthlyOutflowDesc: string;
  netCashflow: string;
  activeAccounts: string;
  ledgerIntegrity: string;
  verifyLedgerBtn: string;
  balanced: string;
  imbalanced: string;
  zeroDiscrepancy: string;
  netDebtsReceivables: string;
  owedToYou: string;
  youOwe: string;
  netDebtsBalanced: string;

  // Quick Stats
  savingsRate: string;
  savingsRateDesc: string;
  dailyAverageBurn: string;
  dailyBurnDesc: string;
  topExpenseAlert: string;
  topExpenseDesc: string;

  // Overview sub-sections
  jalaliPeriodTitle: string;
  jalaliPeriodDesc: string;
  daysRemaining: string;
  daysInMonth: string;
  burnVelocityIndex: string;
  periodProgressTitle: string;
  periodDayProgress: string;
  periodDaysLeft: string;
  periodDayLeftSingle: string;
  periodDaysSpan: string;
  periodFullHistory: string;
  dailyAvgSpend: string;
  dailyAvgPerDay: string;
  periodNetSavings: string;
  periodTxCount: string;
  registeredAccounts: string;
  addCard: string;
  recentTransactionsTitle: string;
  viewAll: string;
  noTransactionsOverview: string;
  pressNShortcut: string;

  // Charts
  sankeyTitle: string;
  sankeyDesc: string;
  sankeyFlowAmount: string;
  sankeyVolume: string;
  noSankeyData: string;
  noSankeyDataSub: string;

  heatmapTitle: string;
  heatmapDesc: string;
  heatmapLegend: string;
  heatmapLess: string;
  heatmapMore: string;
  dayLabel: string;
  txCount: string;

  burnTitle: string;
  burnDesc: string;
  actualSpendLegend: string;
  idealSpendLegend: string;
  projectedSpendLegend: string;
  noBurnData: string;

  outliersTitle: string;
  outliersDesc: string;
  noOutliersTitle: string;
  noOutliersDesc: string;
  anomalyMultiplier: string;
  shareOfTotal: string;
  anomalySpike: string;

  donutTitle: string;
  donutDesc: string;
  noDonutData: string;
  totalMonthExpense: string;
  donutAmount: string;
  donutShare: string;

  // Accounts & Cards
  accountsSectionTitle: string;
  accountsSectionDesc: string;
  addAccountBtn: string;
  currentBalance: string;
  cashWallet: string;

  // Debts & Loans
  debtsSectionTitle: string;
  debtsSectionDesc: string;
  addDebtBtn: string;
  receivablesTitle: string;
  payablesTitle: string;
  receivableBadge: string;
  payableBadge: string;
  settleBtn: string;
  settledStatus: string;
  activeStatus: string;
  remainingLabel: string;
  totalLabel: string;
  dueDateLabel: string;
  repaidRatio: string;
  noDebts: string;

  // Budget Runway Tab
  budgetHeaderTitle: string;
  budgetHeaderDesc: string;
  monthlyBudgetCeiling: string;
  spentSoFar: string;
  dailyRunwayAllowance: string;
  budgetExhaustionEstimate: string;
  safeNoDeficit: string;
  dayOfMonth: string;

  // Transactions list
  journalTitle: string;
  searchPlaceholder: string;
  allCategories: string;
  noTransactions: string;
  noTransactionsSearch: string;
  amountLabel: string;
  dateLabel: string;
  accountLabel: string;
  categoryLabel: string;
  sourceLabel: string;
  actionsLabel: string;
  sourceSms: string;
  sourceManual: string;
  smsBadge: string;
  loadMoreBtn: string;
  loadingMoreBtn: string;
  showingTransactionsCount: string;
  confirmDeleteTx: string;
  deleteTxTooltip: string;

  // Quick Entry Modal
  modalTitle: string;
  smsParserHeader: string;
  smsParserSub: string;
  smsPlaceholder: string;
  smsSuccessNotice: string;
  manualFieldsHeader: string;
  typeExpense: string;
  typeIncome: string;
  amountField: string;
  amountHelp: string;
  accountField: string;
  categoryField: string;
  noteField: string;
  notePlaceholder: string;
  submitTxBtn: string;
  cancelBtn: string;
  recording: string;

  // Settle Modal
  settleTitle: string;
  settleAmount: string;
  settleAccount: string;
  settleSubmitBtn: string;
  specifySettleAmount: string;
  settleExceedError: string;
  selectAccountError: string;

  // Add Account Modal
  newAccountTitle: string;
  accountName: string;
  bankName: string;
  cardLast4: string;
  initialBalance: string;
  saveAccountBtn: string;
  assetTypeLabel: string;
  assetTypeBank: string;
  assetTypeCash: string;
  accountNameRequired: string;

  // Category Management & Icons
  addCategoryBtn: string;
  newCategoryTitle: string;
  categoryName: string;
  categorySlug: string;
  categoryType: string;
  selectIcon: string;
  selectColor: string;
  saveCategoryBtn: string;
  categoryCreatedSuccess: string;
  categoryNameRequired: string;
  categoryDirectoryTitle: string;
  categoryDirectoryDesc: string;

  // Debt Enhancements: Top-Up & Dual Receivables
  topupBtn: string;
  topupModalTitle: string;
  additionalAmount: string;
  fundingSource: string;
  topupSuccess: string;
  topupSubmitBtn: string;
  newTotalRemaining: string;
  newDebtTitle: string;
  debtTypeLabel: string;
  receivableOption: string;
  payableOption: string;
  originTypeLabel: string;
  originCashOutflow: string;
  originCashOutflowDesc: string;
  originServiceIncome: string;
  originServiceIncomeDesc: string;
  incomeCategoryLabel: string;
  contactNameLabel: string;
  contactPhoneLabel: string;
  debtAmountLabel: string;
  sourceAccountLabel: string;
  saveDebtBtn: string;
  debtCreatedSuccess: string;
  serviceIncomeBadge: string;
  directOutflowBadge: string;

  // Toast notices
  txCreatedSuccess: string;
  debtSettledSuccess: string;
  accountCreatedSuccess: string;
  txDeletedSuccess: string;

  // Auth Modal & Session
  authSignIn: string;
  authSignUp: string;
  authWelcomeBack: string;
  authCreateAccountTitle: string;
  authSubtitleSignIn: string;
  authSubtitleSignUp: string;
  authIdentifierLabel: string;
  authIdentifierPlaceholder: string;
  authEmailLabel: string;
  authEmailPlaceholder: string;
  authFullNameLabel: string;
  authFullNamePlaceholder: string;
  authPasswordLabel: string;
  authPasswordPlaceholder: string;
  authConfirmPasswordLabel: string;
  authConfirmPasswordPlaceholder: string;
  authShowPassword: string;
  authHidePassword: string;
  authPasswordHint: string;
  authInvalidEmailError: string;
  authPasswordBlankError: string;
  authPasswordMinLengthError: string;
  authPasswordMaxBytesError: string;
  authPasswordMismatchError: string;
  authSignInBtn: string;
  authSignUpBtn: string;
  authSigningIn: string;
  authCreatingAccount: string;
  authLogout: string;
  authSessionExpired: string;
  authSelfHostedBadge: string;
  authTrustDoubleEntry: string;
  authTrustSmsPrivacy: string;
  authTrustZeroTelemetry: string;

  // Onboarding (Zero Accounts)
  onboardingTitle: string;
  onboardingDesc: string;
  onboardingStep1Title: string;
  onboardingStep1Desc: string;
  onboardingStep1Cta: string;
  onboardingStep2Title: string;
  onboardingStep2Desc: string;
  onboardingNoAccountsYet: string;

  // Account Settings Modal
  accountSettingsBtn: string;
  accountSettingsTitle: string;
  accountSettingsTabProfile: string;
  accountSettingsTabPassword: string;
  accountProfileEmailLabel: string;
  accountProfileUsernameLabel: string;
  accountProfileSaveBtn: string;
  accountProfileSaving: string;
  accountProfileSuccess: string;
  accountCurrentPasswordLabel: string;
  accountNewPasswordLabel: string;
  accountConfirmNewPasswordLabel: string;
  accountChangePasswordBtn: string;
  accountChangingPassword: string;
  accountCurrentPasswordRequired: string;
  accountPasswordSameError: string;
  accountPasswordOtherDevicesNotice: string;
  accountPasswordChangedSuccess: string;

  // Edit Transaction Modal
  editTxTitle: string;
  editTxTooltip: string;
  editTxSaveBtn: string;
  editTxUpdating: string;
  editTxSuccess: string;
  editTxNonEditableBadge: string;
  editTxNonEditableReason: string;
  editTxVoidedBadge: string;
  editTxTypeTransfer: string;
  editTxFromAccount: string;
  editTxToAccount: string;

  // Category Drill Drawer
  drillTitle: string;
  drillTotalSpent: string;
  drillTxCount: string;
  drillBudgetUsage: string;
  drillBudgetCap: string;
  drillNoBudget: string;
  drillTransactionsTitle: string;
  drillEmpty: string;
  drillLoading: string;
  drillClose: string;

  // Heatmap Day Inspector
  dayInspectorTitle: string;
  dayInspectorIncome: string;
  dayInspectorExpense: string;
  dayInspectorNet: string;
  dayInspectorTxTitle: string;
  dayInspectorEmpty: string;
  dayInspectorLoading: string;
  dayInspectorInspectBtn: string;

  // Budgets Cap Editor
  budgetCapsTitle: string;
  budgetCapsDesc: string;
  budgetTotalBudgeted: string;
  budgetSetCap: string;
  budgetEditCap: string;
  budgetSaveCap: string;
  budgetSavingCap: string;
  budgetCapPlaceholder: string;
  budgetCapSavedSuccess: string;
  budgetNoCapSet: string;
  budgetExpenseCategories: string;
  budgetSpentLabel: string;
  budgetCapLabel: string;

  // Quick Entry Chips & Overview Monthly KPIs
  quickChipClear: string;
  quickAmountTip: string;
  dateToday: string;
  dateYesterday: string;
  dateCustom: string;
  smsPasteBtn: string;
  smsParseAndFill: string;
  newCategoryTile: string;
  newCategoryShort: string;
  typeTransfer: string;
  fromAccountLabel: string;
  toAccountLabel: string;
  selectDestinationAccount: string;
  amountEquivalentToman: string;
  customDateJalaliLabel: string;
  customDateGregorianLabel: string;
  monthlyNetSavings: string;
  monthlyNetSavingsDesc: string;
  monthlyTxCount: string;

  // Alert Center
  alertsTitle: string;
  alertsEmptyTitle: string;
  alertsEmptyDesc: string;
  alertsUnreadBadgeLabel: string;
  alertsBellLabel: string;
  alertsMarkRead: string;
  alertsDismiss: string;
  alertsMarkAllRead: string;
  alertsUpdateError: string;
  alertsMarkedAllSuccess: string;
  alertsClose: string;
  alertsUnreadCount: string;
  alertBudgetExceededTitle: string;
  alertBudgetExceededMsg: string;
  alertBudgetWarningTitle: string;
  alertBudgetWarningMsg: string;
  alertDebtOverdueTitle: string;
  alertDebtOverdueMsg: string;
  alertDebtDueSoonTitle: string;
  alertDebtDueSoonTodayMsg: string;
  alertDebtDueSoonMsg: string;
  alertDebtPayableNoun: string;
  alertDebtReceivableNoun: string;
  alertOutlierTitle: string;
  alertOutlierMsg: string;
  alertOutlierFallbackCategory: string;

  // Error Resilience & Offline States
  errorBoundaryTitle: string;
  errorBoundaryDesc: string;
  errorBoundaryTryAgain: string;
  errorBoundaryReload: string;
  offlineBannerText: string;
  partialErrorBannerText: string;
  retryBtn: string;
  ledgerUnavailable: string;
  dataUnavailableShort: string;
  confirmModalTitle: string;
  confirmModalConfirm: string;
  confirmModalCancel: string;
  txDeletedError: string;

  // Footer
  footerText: string;
}

export const translations: Record<Language, Translations> = {
  en: {
    // Brand & Nav
    brandName: 'FinFlow',
    brandTagline: 'Executive Wealth & Double-Entry Ledger OS',
    tabOverview: 'Overview',
    tabLedger: 'Transactions',
    tabAnalytics: 'Analytics',
    tabAccounts: 'Accounts',
    tabDebts: 'Debts',
    tabBudgets: 'Budgets',
    navMore: 'More',
    navDebtsShort: 'Debts',
    navAdd: 'Add',
    quickEntryBtn: 'Fast Entry',
    quickEntryShortcut: 'Press N',

    // Header & Controls
    languageSwitch: 'فارسی',
    refreshTooltip: 'Reload Live Data',
    periodLabel: 'Solar Period',
    liquidNetWorthBadge: 'Liquid Net Worth',
    range7d: '7D',
    range30d: '30D',
    rangeMonth: 'Month',
    range1y: '1Y',
    rangeAll: 'All',
    range7dLabel: 'Last 7 Days',
    range30dLabel: 'Last 30 Days',
    range1yLabel: 'Last 1 Year',
    rangeAllLabel: 'All Time',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',

    // KPIs
    liquidNetWorth: 'Liquid Net Worth',
    liquidNetWorthDesc: 'Cash & bank balances minus debts',
    totalAssets: 'Total Assets',
    totalLiabilities: 'Total Liabilities',
    monthlyInflow: 'Inflow',
    monthlyInflowDesc: 'Total income in this period',
    monthlyOutflow: 'Outflow',
    monthlyOutflowDesc: 'Total spending in this period',
    netCashflow: 'Net Cash Flow',
    activeAccounts: 'Active Accounts',
    ledgerIntegrity: 'Double-Entry Invariant',
    verifyLedgerBtn: 'Verify Ledger',
    balanced: '100% Balanced',
    imbalanced: 'Audit Alert: Imbalanced',
    zeroDiscrepancy: 'Zero Discrepancy (Assets = Liabilities + Equity)',
    netDebtsReceivables: 'Net Debts & Receivables',
    owedToYou: 'Owed to you',
    youOwe: 'You owe',
    netDebtsBalanced: 'All settled',

    // Quick Stats
    savingsRate: 'Net Savings Rate',
    savingsRateDesc: 'Retained percentage of total monthly income',
    dailyAverageBurn: 'Daily Average Burn',
    dailyBurnDesc: 'Average daily expense velocity',
    topExpenseAlert: 'Top Expenditure Alert',
    topExpenseDesc: 'Single largest outflow this month',

    // Overview sub-sections
    jalaliPeriodTitle: 'Solar Hijri Calendar & Financial Period',
    jalaliPeriodDesc: 'Dynamic variable-length solar months (31 & 30 days) and burn rate watchdog active.',
    daysRemaining: 'Days Remaining',
    daysInMonth: 'of {total} days',
    burnVelocityIndex: 'Burn Index',
    periodProgressTitle: 'Period Progress',
    periodDayProgress: 'Day {day} of {total}',
    periodDaysLeft: '{left} days left',
    periodDayLeftSingle: '1 day left',
    periodDaysSpan: '{days} days',
    periodFullHistory: 'Full history',
    dailyAvgSpend: 'Daily Avg Spend',
    dailyAvgPerDay: '/ day',
    periodNetSavings: 'Net Savings',
    periodTxCount: 'Transactions',
    registeredAccounts: 'Cards & Accounts',
    addCard: 'Add Card',
    recentTransactionsTitle: 'Recent Posted Transactions',
    viewAll: 'View All',
    noTransactionsOverview: 'No transactions recorded for this month yet. Press [N] for fast entry.',
    pressNShortcut: 'Press N for sub-3s entry',

    // Charts
    sankeyTitle: 'Cash Flow River (Sankey Flow)',
    sankeyDesc: 'Inflows -> Bank Accounts -> Category Allocation & Retained Savings',
    sankeyFlowAmount: 'Flow Volume',
    sankeyVolume: 'Volume',
    noSankeyData: 'Insufficient cash flow data for this month.',
    noSankeyDataSub: 'Post a few transactions to visualize the double-entry flow.',

    heatmapTitle: 'Solar Hijri Spending Heatmap',
    heatmapDesc: 'Daily expenditure intensity across variable-length solar calendar days',
    heatmapLegend: 'Solar month spending intensity ({days} days)',
    heatmapLess: 'Less',
    heatmapMore: 'More',
    dayLabel: 'Day',
    txCount: 'txs',

    burnTitle: 'Cumulative Burn Trajectory vs Runway',
    burnDesc: 'Running daily cumulative spend plotted against monthly budget ceiling',
    actualSpendLegend: 'Actual Cumulative Spend',
    idealSpendLegend: 'Ideal Linear Budget',
    projectedSpendLegend: 'Projected Spend (Current Slope)',
    noBurnData: 'Budget runway data not available.',

    outliersTitle: 'Outlier Spending Watchdog',
    outliersDesc: 'Statistical anomaly detection flagging high-magnitude spending spikes (>2.5x median)',
    noOutliersTitle: 'No anomalous or outlier expenditures detected.',
    noOutliersDesc: 'The statistical watchdog rates all current expenses within normal operational variance.',
    anomalyMultiplier: 'x Median Expense',
    shareOfTotal: 'Share of Month',
    anomalySpike: 'Identified Anomaly Spike',

    donutTitle: 'Expense Category Allocation',
    donutDesc: 'Expenditure distribution and percentage weight per category',
    noDonutData: 'No expenses recorded in categories yet.',
    totalMonthExpense: 'Total Month Expenses',
    donutAmount: 'Amount',
    donutShare: 'Share',

    // Accounts & Cards
    accountsSectionTitle: 'Registered Bank Cards & Liquidity Pools',
    accountsSectionDesc: 'Real-time asset balances backed by the atomic double-entry ledger',
    addAccountBtn: 'Add Account / Card',
    currentBalance: 'Current Balance',
    cashWallet: 'Cash Wallet',

    // Debts & Loans
    debtsSectionTitle: 'Credit & Loan Settlement Ledger',
    debtsSectionDesc: 'Manage payables and receivables with atomic bank account settlement integration',
    addDebtBtn: 'New Debt / Loan',
    receivablesTitle: 'Receivables (Money Lent / Talab)',
    payablesTitle: 'Payables (Money Borrowed / Qarz)',
    receivableBadge: 'Receivable (Owed to You)',
    payableBadge: 'Payable (You Owe)',
    settleBtn: 'Settle Payment',
    settledStatus: 'Fully Settled',
    activeStatus: 'Active Balance',
    remainingLabel: 'Remaining Balance',
    totalLabel: 'of Total',
    dueDateLabel: 'Due Date',
    repaidRatio: 'Repaid',
    noDebts: 'No active debts or loans recorded.',

    // Budget Runway Tab
    budgetHeaderTitle: 'Solar Hijri Monthly Budget Runway Analysis',
    budgetHeaderDesc: 'Dynamic Solar Hijri calendar calculations (31 days in H1, 30 days in H2, 29/30 in Esfand) projecting liquidity runway and exhaustion date.',
    monthlyBudgetCeiling: 'Monthly Budget Ceiling',
    spentSoFar: 'Spent to Date',
    dailyRunwayAllowance: 'Daily Runway Allowance',
    budgetExhaustionEstimate: 'Estimated Exhaustion',
    safeNoDeficit: 'Safe (No Deficit)',
    dayOfMonth: 'Day {day} of month',

    // Transactions list
    journalTitle: 'Double-Entry Transactions Journal',
    searchPlaceholder: 'Search transactions by description or reference...',
    allCategories: 'All Categories',
    noTransactions: 'No transactions found for the selected month.',
    noTransactionsSearch: 'No transactions match your search query.',
    amountLabel: 'Amount (k-Toman)',
    dateLabel: 'Solar Date',
    accountLabel: 'Bank Account',
    categoryLabel: 'Category',
    sourceLabel: 'Source',
    actionsLabel: 'Actions',
    sourceSms: 'Auto SMS',
    sourceManual: 'Manual',
    smsBadge: 'SMS',
    loadMoreBtn: 'Load more',
    loadingMoreBtn: 'Loading...',
    showingTransactionsCount: 'Showing {shown} of {total}',
    confirmDeleteTx: 'Are you sure you want to delete this transaction and reverse its ledger balance?',
    deleteTxTooltip: 'Delete Entry & Revert Balance',

    // Quick Entry Modal
    modalTitle: 'Sub-3s Fast Transaction Entry',
    smsParserHeader: 'Smart Bank SMS AI Parser',
    smsParserSub: 'Paste Iranian bank SMS text below to auto-extract amount, date, and card in <50ms',
    smsPlaceholder: 'Paste SMS here (e.g. بانک ملت\nبرداشت: ۵۰,۰۰۰ ریال\nکارت: ۶۱۰۴۳۳******۱۲۳۴)...',
    smsSuccessNotice: 'SMS parsed successfully! Fields populated below automatically.',
    manualFieldsHeader: 'Transaction Parameters',
    typeExpense: 'Expense',
    typeIncome: 'Income',
    amountField: 'Amount (k-Toman)',
    amountHelp: '1 k-Toman = 1,000 Tomans = 10,000 Rials',
    accountField: 'Bank Account / Card',
    categoryField: 'Expense / Income Category',
    noteField: 'Transaction Description / Merchant',
    notePlaceholder: 'e.g. Hyperstar groceries, Snapp fare, Office lunch...',
    submitTxBtn: 'Post to Double-Entry Ledger',
    cancelBtn: 'Cancel (Esc)',
    recording: 'Posting...',

    // Settle Modal
    settleTitle: 'Execute Debt / Loan Settlement',
    settleAmount: 'Settlement Amount (k-Toman)',
    settleAccount: 'Settlement Bank Account',
    settleSubmitBtn: 'Execute Settlement & Update Balance',
    specifySettleAmount: 'Please specify the settlement amount.',
    settleExceedError: 'Settlement amount cannot exceed the remaining debt balance.',
    selectAccountError: 'Please select a valid settlement bank account.',

    // Add Account Modal
    newAccountTitle: 'Register New Bank Card or Account',
    accountName: 'Account / Card Name',
    bankName: 'Issuing Bank Name',
    cardLast4: 'Last 4 Digits of Card',
    initialBalance: 'Initial Balance (k-Toman)',
    saveAccountBtn: 'Save Account',
    assetTypeLabel: 'Asset Classification:',
    assetTypeBank: 'Bank Card / Account',
    assetTypeCash: 'Cash Wallet',
    accountNameRequired: 'Account or card name is required.',

    // Category Management & Icons
    addCategoryBtn: 'Add Category',
    newCategoryTitle: 'Create Custom Category',
    categoryName: 'Category Name (English)',
    categorySlug: 'Unique Slug / Identifier',
    categoryType: 'Classification Type',
    selectIcon: 'Select Visual Icon',
    selectColor: 'Color Accent Token',
    saveCategoryBtn: 'Create Category',
    categoryCreatedSuccess: 'New category created successfully!',
    categoryNameRequired: 'Category name is required.',
    categoryDirectoryTitle: 'Category Directory & Visual Icons',
    categoryDirectoryDesc: 'Manage custom categories, icon badges, and classification tokens',

    // Debt Enhancements: Top-Up & Dual Receivables
    topupBtn: 'Top-Up',
    topupModalTitle: 'Top-Up Loan / Debt Balance',
    additionalAmount: 'Additional Amount (k-Toman)',
    fundingSource: 'Funding Bank Account',
    topupSuccess: 'Debt successfully topped up with atomic ledger posting!',
    topupSubmitBtn: 'Confirm Top-Up',
    newTotalRemaining: 'New Remaining Balance',
    newDebtTitle: 'Create New Debt or Loan',
    debtTypeLabel: 'Debt Type',
    receivableOption: 'Receivable (Money Owed to You)',
    payableOption: 'Payable (Money You Owe)',
    originTypeLabel: 'Receivable Mode',
    originCashOutflow: 'Direct Outflow / Reimbursable',
    originCashOutflowDesc: 'You paid from your bank card on their behalf. Card is debited now.',
    originServiceIncome: 'Service Rendered / Income Accrual',
    originServiceIncomeDesc: 'Work or service done. No bank card deduction now; automatically posts to Income when settled.',
    incomeCategoryLabel: 'Target Income Category',
    contactNameLabel: 'Contact / Person Name',
    contactPhoneLabel: 'Contact Phone (Optional)',
    debtAmountLabel: 'Principal Amount (k-Toman)',
    sourceAccountLabel: 'Bank Card Account',
    saveDebtBtn: 'Create Debt Record',
    debtCreatedSuccess: 'Debt record created successfully!',
    serviceIncomeBadge: 'Service Accrual',
    directOutflowBadge: 'Direct Outflow',

    // Toast notices
    txCreatedSuccess: 'Transaction successfully posted with atomic double-entry balance!',
    debtSettledSuccess: 'Debt settlement executed! Bank card balance updated atomically.',
    accountCreatedSuccess: 'New account registered successfully!',
    txDeletedSuccess: 'Transaction deleted successfully and ledger balance restored.',

    // Auth Modal & Session
    authSignIn: 'Sign In',
    authSignUp: 'Create Account',
    authWelcomeBack: 'Welcome Back',
    authCreateAccountTitle: 'Welcome to FinFlow',
    authSubtitleSignIn: 'Access your financial command center',
    authSubtitleSignUp: 'Self-hosted, private personal finance with Jalali calendar & k-Toman',
    authIdentifierLabel: 'Email or Username',
    authIdentifierPlaceholder: 'user@finflow.ir or username',
    authEmailLabel: 'Email Address',
    authEmailPlaceholder: 'user@finflow.ir',
    authFullNameLabel: 'Full Name',
    authFullNamePlaceholder: 'e.g. Amir Hossein',
    authPasswordLabel: 'Password',
    authPasswordPlaceholder: 'Enter password',
    authConfirmPasswordLabel: 'Confirm Password',
    authConfirmPasswordPlaceholder: 'Re-enter password',
    authShowPassword: 'Show password',
    authHidePassword: 'Hide password',
    authPasswordHint: 'At least 8 characters (up to 72 UTF-8 bytes)',
    authInvalidEmailError: 'Enter a valid email address',
    authPasswordBlankError: 'Password cannot be empty or spaces only',
    authPasswordMinLengthError: 'Password must be at least 8 characters',
    authPasswordMaxBytesError: 'Password cannot exceed 72 UTF-8 bytes',
    authPasswordMismatchError: 'Passwords do not match',
    authSignInBtn: 'Sign In to FinFlow',
    authSignUpBtn: 'Create Account & Start',
    authSigningIn: 'Signing in...',
    authCreatingAccount: 'Creating account...',
    authLogout: 'Sign Out',
    authSessionExpired: 'Your session has expired. Please sign in again.',
    authSelfHostedBadge: 'Self-hosted double-entry ledger · Zero telemetry',
    authTrustDoubleEntry: 'Double-entry ledger with native Jalali calendar and k-Toman precision',
    authTrustSmsPrivacy: 'Bank SMS text is parsed locally to your ledger with no bank credentials',
    authTrustZeroTelemetry: 'Private self-hosted storage with no ads or third-party tracking',

    // Onboarding (Zero Accounts)
    onboardingTitle: 'Set up your ledger',
    onboardingDesc: 'Add your first bank card or cash wallet to start tracking balances and cash flow.',
    onboardingStep1Title: 'Add your first card or wallet',
    onboardingStep1Desc: 'Create a bank account or cash wallet with its current balance',
    onboardingStep1Cta: 'Add Account / Card',
    onboardingStep2Title: 'Log entries or paste a bank SMS',
    onboardingStep2Desc: 'Press N for fast manual entry or paste Iranian bank SMS text without sharing bank logins',
    onboardingNoAccountsYet: 'No accounts added yet',

    // Account Settings Modal
    accountSettingsBtn: 'Account settings',
    accountSettingsTitle: 'Account Settings',
    accountSettingsTabProfile: 'Profile',
    accountSettingsTabPassword: 'Change Password',
    accountProfileEmailLabel: 'Email',
    accountProfileUsernameLabel: 'Username',
    accountProfileSaveBtn: 'Save Profile',
    accountProfileSaving: 'Saving...',
    accountProfileSuccess: 'Profile updated',
    accountCurrentPasswordLabel: 'Current Password',
    accountNewPasswordLabel: 'New Password',
    accountConfirmNewPasswordLabel: 'Confirm New Password',
    accountChangePasswordBtn: 'Update Password',
    accountChangingPassword: 'Updating...',
    accountCurrentPasswordRequired: 'Enter your current password',
    accountPasswordSameError: 'New password must be different from your current password',
    accountPasswordOtherDevicesNotice: 'Updating your password keeps this device signed in and signs out all other devices.',
    accountPasswordChangedSuccess: 'Password updated. Other devices have been signed out.',

    // Edit Transaction Modal
    editTxTitle: 'Edit Posted Transaction',
    editTxTooltip: 'Edit Transaction',
    editTxSaveBtn: 'Save Changes',
    editTxUpdating: 'Updating...',
    editTxSuccess: 'Transaction updated atomically and ledger balances synchronized!',
    editTxNonEditableBadge: 'Locked / Structural',
    editTxNonEditableReason: 'Voided transactions, debt settlements, and opening/loan entries cannot be edited directly.',
    editTxVoidedBadge: 'Voided',
    editTxTypeTransfer: 'Transfer',
    editTxFromAccount: 'From Account',
    editTxToAccount: 'To Account',

    // Category Drill Drawer
    drillTitle: 'Category Breakdown',
    drillTotalSpent: 'Month Total',
    drillTxCount: 'Transactions',
    drillBudgetUsage: 'Budget Usage',
    drillBudgetCap: 'Monthly Cap',
    drillNoBudget: 'No budget cap configured for this category',
    drillTransactionsTitle: 'Category Transactions',
    drillEmpty: 'No transactions recorded in this category for the selected month.',
    drillLoading: 'Loading category drill-down...',
    drillClose: 'Close',

    // Heatmap Day Inspector
    dayInspectorTitle: 'Daily Ledger Inspector',
    dayInspectorIncome: 'Day Income',
    dayInspectorExpense: 'Day Expense',
    dayInspectorNet: 'Net Flow',
    dayInspectorTxTitle: 'Day Transactions',
    dayInspectorEmpty: 'No transactions posted on this day.',
    dayInspectorLoading: 'Loading day transactions...',
    dayInspectorInspectBtn: 'Inspect Day',

    // Budgets Cap Editor
    budgetCapsTitle: 'Monthly Category Budget Caps',
    budgetCapsDesc: 'Set spending ceilings per expense category for the selected solar month',
    budgetTotalBudgeted: 'Total Budgeted',
    budgetSetCap: 'Set Cap',
    budgetEditCap: 'Edit Cap',
    budgetSaveCap: 'Save Cap',
    budgetSavingCap: 'Saving...',
    budgetCapPlaceholder: 'Cap in k-Toman (e.g. 5000)',
    budgetCapSavedSuccess: 'Monthly budget cap saved!',
    budgetNoCapSet: 'No cap set',
    budgetExpenseCategories: 'Expense Categories',
    budgetSpentLabel: 'Spent',
    budgetCapLabel: 'Cap',

    // Quick Entry Chips & Overview Monthly KPIs
    quickChipClear: 'Clear',
    quickAmountTip: 'Tip: Enter amounts >= 10,000 k-Toman for 10M+ Toman entries (1 k-Toman = 1,000 Tomans)',
    dateToday: 'Today',
    dateYesterday: 'Yesterday',
    dateCustom: 'Custom',
    smsPasteBtn: 'SMS Paste',
    smsParseAndFill: 'Parse & Fill',
    newCategoryTile: 'New',
    newCategoryShort: 'New Category',
    typeTransfer: 'Transfer',
    fromAccountLabel: 'From Account',
    toAccountLabel: 'To Account',
    selectDestinationAccount: 'Select destination...',
    amountEquivalentToman: 'Tomans',
    customDateJalaliLabel: 'Jalali Date',
    customDateGregorianLabel: 'Gregorian Date',
    monthlyNetSavings: 'Monthly Net Savings',
    monthlyNetSavingsDesc: 'Monthly inflow minus monthly outflow',
    monthlyTxCount: 'Monthly Transactions',

    // Alert Center
    alertsTitle: 'Alert Center',
    alertsEmptyTitle: 'All caught up',
    alertsEmptyDesc: 'No active budget, debt, or spending alerts right now.',
    alertsUnreadBadgeLabel: '{count} unread alerts',
    alertsBellLabel: 'Open Alert Center',
    alertsMarkRead: 'Mark read',
    alertsDismiss: 'Dismiss',
    alertsMarkAllRead: 'Mark all read',
    alertsUpdateError: 'Could not update alert status. Try again.',
    alertsMarkedAllSuccess: 'All alerts marked as read.',
    alertsClose: 'Close alerts',
    alertsUnreadCount: '{count} unread',
    alertBudgetExceededTitle: 'Budget exceeded: {category}',
    alertBudgetExceededMsg: 'Spent {spent} ({pct}% of {budget} budget) this month.',
    alertBudgetWarningTitle: 'Budget warning: {category}',
    alertBudgetWarningMsg: 'Spent {spent} ({pct}% of {budget} budget) this month.',
    alertDebtOverdueTitle: 'Overdue {noun}: {contact}',
    alertDebtOverdueMsg: '{days} days overdue. Remaining balance: {amount}.',
    alertDebtDueSoonTitle: 'Due soon {noun}: {contact}',
    alertDebtDueSoonTodayMsg: 'Due today. Remaining balance: {amount}.',
    alertDebtDueSoonMsg: 'Due in {days} days. Remaining balance: {amount}.',
    alertDebtPayableNoun: 'payable',
    alertDebtReceivableNoun: 'receivable',
    alertOutlierTitle: 'Unusual expense in {category}',
    alertOutlierMsg: '{amount} ({multiplier}x median, {pct}% of monthly spend).',
    alertOutlierFallbackCategory: 'Spending',

    // Error Resilience & Offline States
    errorBoundaryTitle: 'Something went wrong',
    errorBoundaryDesc: 'An unexpected interface error occurred. Your saved ledger data is safe.',
    errorBoundaryTryAgain: 'Try again',
    errorBoundaryReload: 'Reload page',
    offlineBannerText: 'You are offline. Showing last loaded data; live updates are paused.',
    partialErrorBannerText: 'Some sections failed to refresh ({count}). Showing last available data.',
    retryBtn: 'Retry',
    ledgerUnavailable: 'Unavailable',
    dataUnavailableShort: '—',
    confirmModalTitle: 'Confirm action',
    confirmModalConfirm: 'Delete',
    confirmModalCancel: 'Cancel',
    txDeletedError: 'Could not delete transaction. Please try again.',

    // Footer
    footerText: 'FinFlow Executive Wealth OS • Double-Entry Kernel & Native Solar Calendar',
  },
  fa: {
    // Brand & Nav
    brandName: 'فین‌فلو',
    brandTagline: 'سیستم جامع مدیریت دارایی و ثروت با لجر دوطرفه',
    tabOverview: 'پیشخوان',
    tabLedger: 'تراکنش‌ها',
    tabAnalytics: 'تحلیل‌ها',
    tabAccounts: 'حساب‌ها',
    tabDebts: 'دفتر قرض',
    tabBudgets: 'بودجه',
    navMore: 'بیشتر',
    navDebtsShort: 'قرض',
    navAdd: 'ثبت',
    quickEntryBtn: 'ثبت سریع',
    quickEntryShortcut: 'کلید N',

    // Header & Controls
    languageSwitch: 'English',
    refreshTooltip: 'بارگذاری مجدد اطلاعات',
    periodLabel: 'دوره شمسی',
    liquidNetWorthBadge: 'ثروت نقد (Net Worth)',
    range7d: '۷ روز',
    range30d: '۳۰ روز',
    rangeMonth: 'ماهانه',
    range1y: '۱ سال',
    rangeAll: 'همه',
    range7dLabel: '۷ روز گذشته',
    range30dLabel: '۳۰ روز گذشته',
    range1yLabel: '۱ سال گذشته',
    rangeAllLabel: 'کل دوره',
    prevMonth: 'ماه قبل',
    nextMonth: 'ماه بعد',

    // KPIs
    liquidNetWorth: 'کل ثروت نقد (Net Worth)',
    liquidNetWorthDesc: 'موجودی نقد و حساب‌ها منهای بدهی‌ها',
    totalAssets: 'کل دارایی‌ها',
    totalLiabilities: 'کل بدهی‌ها',
    monthlyInflow: 'ورودی (درآمد)',
    monthlyInflowDesc: 'مجموع درآمد ثبت‌شده در این دوره',
    monthlyOutflow: 'خروجی (هزینه)',
    monthlyOutflowDesc: 'مجموع مخارج ثبت‌شده در این دوره',
    netCashflow: 'جریان خالص نقد',
    activeAccounts: 'حساب‌های فعال',
    ledgerIntegrity: 'تراز لجر دوطرفه',
    verifyLedgerBtn: 'بررسی تراز لجر',
    balanced: '۱۰۰٪ متوازن',
    imbalanced: 'هشدار حسابرسی: نامتوازن',
    zeroDiscrepancy: 'بدون انحراف (دارایی = بدهی + سرمایه)',
    netDebtsReceivables: 'خالص طلب و بدهی',
    owedToYou: 'طلب شما',
    youOwe: 'بدهی شما',
    netDebtsBalanced: 'تسویه کامل',

    // Quick Stats
    savingsRate: 'نرخ پس‌انداز ماه',
    savingsRateDesc: 'درصد باقی‌مانده از کل درآمد ماهانه',
    dailyAverageBurn: 'میانگین خرج روزانه',
    dailyBurnDesc: 'سرعت سوخت نقدینگی در هر روز',
    topExpenseAlert: 'بزرگ‌ترین هزینه ماه',
    topExpenseDesc: 'گران‌ترین خرید منفرد ثبت‌شده',

    // Overview sub-sections
    jalaliPeriodTitle: 'تقویم جلالی و دوره مالی',
    jalaliPeriodDesc: 'پایش سرعت سوخت بودجه و محاسبات طول متغیر ماه‌های خورشیدی (۳۱ و ۳۰ روزه) فعال است.',
    daysRemaining: 'روزهای باقی‌مانده',
    daysInMonth: 'از {total} روز',
    burnVelocityIndex: 'شاخص سوخت',
    periodProgressTitle: 'پیشرفت دوره',
    periodDayProgress: 'روز {day} از {total}',
    periodDaysLeft: '{left} روز مانده',
    periodDayLeftSingle: '۱ روز مانده',
    periodDaysSpan: '{days} روز',
    periodFullHistory: 'کل تاریخچه',
    dailyAvgSpend: 'میانگین خرج روزانه',
    dailyAvgPerDay: 'در روز',
    periodNetSavings: 'خالص دوره',
    periodTxCount: 'تعداد تراکنش',
    registeredAccounts: 'کارت‌ها و حساب‌ها',
    addCard: 'افزودن کارت',
    recentTransactionsTitle: 'آخرین تراکنش‌های ثبت‌شده',
    viewAll: 'مشاهده همه',
    noTransactionsOverview: 'هنوز تراکنشی در این ماه ثبت نشده است. کلید [N] را برای ثبت سریع فشار دهید.',
    pressNShortcut: 'کلید میانبر N برای ثبت زیر ۳ ثانیه',

    // Charts
    sankeyTitle: 'نمودار جریان وجوه نقد (Sankey Flow)',
    sankeyDesc: 'درآمد ➔ کارت‌های بانکی ➔ تخصیص به هزینه‌ها و پس‌انداز',
    sankeyFlowAmount: 'مبلغ جریان',
    sankeyVolume: 'حجم',
    noSankeyData: 'داده‌های جریان نقدینگی برای این ماه کافی نیست.',
    noSankeyDataSub: 'با ثبت چند تراکنش، نمودار سانکی جریان وجوه را نمایش خواهد داد.',

    heatmapTitle: 'تقویم حرارتی خرج‌کرد خورشیدی (Jalali Heatmap)',
    heatmapDesc: 'شدت ولخرجی در روزهای مختلف ماه شمسی جاری (طول متغیر ۳۱ / ۳۰ روزه)',
    heatmapLegend: 'شدت خرج‌کرد روزهای ماه جلالی ({days} روز)',
    heatmapLess: 'کمتر',
    heatmapMore: 'بیشتر',
    dayLabel: 'روز',
    txCount: 'تراکنش',

    burnTitle: 'مخارج تجمعی در برابر خط بودجه (Cumulative Burn)',
    burnDesc: 'شیب واقعی خرج‌کرد روزانه در برابر خط سقف بودجه ماهانه',
    actualSpendLegend: 'مخارج واقعی تجمعی',
    idealSpendLegend: 'خط بودجه ایده‌آل',
    projectedSpendLegend: 'پیش‌بینی با شیب فعلی',
    noBurnData: 'اطلاعات سوخت بودجه در دسترس نیست.',

    outliersTitle: 'دیده‌بان هزینه‌های درشت و ناهنجار (Top Outliers)',
    outliersDesc: 'جهش‌های آماری بالای ۲.۵ برابر میانه مخارج ماه',
    noOutliersTitle: 'هیچ هزینه ناهنجار یا خارج از الگویی ثبت نشده است.',
    noOutliersDesc: 'دیده‌بان آماری تمام مخارج شما را در محدوده نرمال ارزیابی می‌کند.',
    anomalyMultiplier: 'برابر میانه مخارج',
    shareOfTotal: 'سهم از کل ماه',
    anomalySpike: 'جهش هزینه‌ای شناسایی‌شده',

    donutTitle: 'نمودار آبشاری سهم دسته‌بندی‌ها (Category Donut)',
    donutDesc: 'تفکیک مخارج بر اساس دسته‌بندی‌ها و سهم درصدی',
    noDonutData: 'هنوز هزینه‌ای در دسته‌بندی‌ها ثبت نشده است.',
    totalMonthExpense: 'مجموع مخارج ماه',
    donutAmount: 'مبلغ',
    donutShare: 'سهم',

    // Accounts & Cards
    accountsSectionTitle: 'کارت‌ها و حساب‌های بانکی متصل به لجر',
    accountsSectionDesc: 'تراز لحظه‌ای دارایی‌ها بر مبنای دفتر کل دوطرفه',
    addAccountBtn: 'افزودن کارت یا حساب',
    currentBalance: 'موجودی فعلی',
    cashWallet: 'کیف پول نقد',

    // Debts & Loans
    debtsSectionTitle: 'دفتر قرض و طلب (Debts & Loans Book)',
    debtsSectionDesc: 'مدیریت مطالبات و بدهی‌ها با اتصال مستقیم به گردش حساب‌ها و تسویه اتمیک',
    addDebtBtn: 'ثبت قرض یا طلب جدید',
    receivablesTitle: 'طلبکاری‌ها (قرض داده شده به دیگران)',
    payablesTitle: 'بدهکاری‌ها (قرض گرفته شده از دیگران)',
    receivableBadge: 'طلب از ایشان',
    payableBadge: 'قرض از ایشان',
    settleBtn: 'تسویه',
    settledStatus: 'تسویه کامل',
    activeStatus: 'در جریان (فعال)',
    remainingLabel: 'مانده بدهی',
    totalLabel: 'از کل',
    dueDateLabel: 'سررسید',
    repaidRatio: 'بازپرداخت',
    noDebts: 'هیچ قرض یا طلبی ثبت نشده است.',

    // Budget Runway Tab
    budgetHeaderTitle: 'محاسبات نرخ سوخت بودجه در تقویم خورشیدی',
    budgetHeaderDesc: 'فرمول‌های هوش مالی فین‌فلو با توجه به تعداد دقیق روزهای ماه‌های خورشیدی (۳۱ روز نیمه اول، ۳۰ روز نیمه دوم، ۲۹/۳۰ روز اسفند) سرعت سوخت نقدینگی و روز احتمالی اتمام بودجه را محاسبه و هشدار می‌دهند.',
    monthlyBudgetCeiling: 'سقف بودجه ماهانه',
    spentSoFar: 'مخارج تا امروز',
    dailyRunwayAllowance: 'سهمیه خرج روزانه مجاز',
    budgetExhaustionEstimate: 'تخمین روز اتمام بودجه',
    safeNoDeficit: 'امن (بدون کسری)',
    dayOfMonth: 'روز {day} ماه',

    // Transactions list
    journalTitle: 'دفتر روزنامه تراکنش‌های مالی',
    searchPlaceholder: 'جستجو در شرح تراکنش‌ها یا شماره پیگیری...',
    allCategories: 'همه دسته‌بندی‌ها',
    noTransactions: 'هیچ تراکنشی برای این ماه ثبت نشده است.',
    noTransactionsSearch: 'هیچ تراکنشی مطابق با جستجو یافت نشد.',
    amountLabel: 'مبلغ به کیلوتومان',
    dateLabel: 'تاریخ جلالی',
    accountLabel: 'حساب بانکی',
    categoryLabel: 'دسته‌بندی',
    sourceLabel: 'منبع ثبت',
    actionsLabel: 'عملیات',
    sourceSms: 'پیامک خودکار',
    sourceManual: 'ورود دستی',
    smsBadge: 'پیامک',
    loadMoreBtn: 'نمایش بیشتر',
    loadingMoreBtn: 'در حال بارگذاری...',
    showingTransactionsCount: 'نمایش {shown} از {total}',
    confirmDeleteTx: 'آیا از حذف این تراکنش و برگشت تراز حساب‌ها اطمینان دارید؟',
    deleteTxTooltip: 'حذف سند و بازگشت تراز',

    // Quick Entry Modal
    modalTitle: 'ثبت سریع تراکنش (زیر ۳ ثانیه)',
    smsParserHeader: 'پردازشگر هوشمند پیامک بانکی',
    smsParserSub: 'متن پیامک بانک را بچسبانید تا مبلغ، تاریخ و کارت در کسری از ثانیه استخراج شود',
    smsPlaceholder: 'پیامک بانک را اینجا Paste کنید (مثال: بانک ملت\nبرداشت: ۵۰,۰۰۰ ریال\nکارت: ۱۲۳۴)...',
    smsSuccessNotice: 'پیامک با موفقیت پردازش و فیلدهای فرم به‌صورت خودکار پر شد.',
    manualFieldsHeader: 'مشخصات تراکنش',
    typeExpense: 'هزینه',
    typeIncome: 'درآمد',
    amountField: 'مبلغ (کیلوتومان)',
    amountHelp: '۱ کیلوتومان = ۱,۰۰۰ تومان = ۱۰,۰۰۰ ریال',
    accountField: 'کارت یا حساب بانکی',
    categoryField: 'دسته‌بندی تراکنش',
    noteField: 'شرح تراکنش و فروشگاه',
    notePlaceholder: 'مثلاً: خرید هایپراستار، کرایه اسنپ، ناهار کاری...',
    submitTxBtn: 'ثبت قطعی در دفتر کل',
    cancelBtn: 'انصراف (Esc)',
    recording: 'در حال ثبت...',

    // Settle Modal
    settleTitle: 'تسویه قرض یا طلب',
    settleAmount: 'مبلغ تسویه (کیلوتومان)',
    settleAccount: 'حساب بانکی تسویه',
    settleSubmitBtn: 'اجرای تسویه و تغییر تراز',
    specifySettleAmount: 'لطفاً مبلغ تسویه را مشخص کنید.',
    settleExceedError: 'مبلغ تسویه نمی‌تواند بیشتر از مانده بدهی باشد.',
    selectAccountError: 'حساب بانکی تسویه را انتخاب کنید.',

    // Add Account Modal
    newAccountTitle: 'تعریف کارت یا حساب بانکی جدید',
    accountName: 'نام کارت یا حساب',
    bankName: 'نام بانک',
    cardLast4: '۴ رقم آخر کارت',
    initialBalance: 'موجودی اولیه (کیلوتومان)',
    saveAccountBtn: 'ذخیره کارت',
    assetTypeLabel: 'نوع دارایی:',
    assetTypeBank: 'کارت / حساب بانکی',
    assetTypeCash: 'کیف پول نقد',
    accountNameRequired: 'نام حساب یا کارت الزامی است.',

    // Category Management & Icons
    addCategoryBtn: 'افزودن دسته‌بندی',
    newCategoryTitle: 'ایجاد دسته‌بندی دلخواه',
    categoryName: 'نام دسته‌بندی (انگلیسی)',
    categorySlug: 'شناسه یکتا (Slug)',
    categoryType: 'نوع دسته‌بندی',
    selectIcon: 'انتخاب آیکون گرافیکی',
    selectColor: 'انتخاب رنگ دسته‌بندی',
    saveCategoryBtn: 'ایجاد دسته‌بندی',
    categoryCreatedSuccess: 'دسته‌بندی جدید با موفقیت ایجاد شد!',
    categoryNameRequired: 'نام دسته‌بندی الزامی است.',
    categoryDirectoryTitle: 'فهرست دسته‌بندی‌ها و آیکون‌ها',
    categoryDirectoryDesc: 'مدیریت دسته‌بندی‌های اختصاصی، نشان‌های بصری و رنگ‌های طبقه‌بندی',

    // Debt Enhancements: Top-Up & Dual Receivables
    topupBtn: 'افزایش بدهی',
    topupModalTitle: 'افزایش مبلغ بدهی / طلب',
    additionalAmount: 'مبلغ اضافه (کیلوتومان)',
    fundingSource: 'حساب بانکی پرداخت / دریافت',
    topupSuccess: 'مبلغ بدهی با موفقیت افزایش یافت و تراکنش بانکی ثبت شد!',
    topupSubmitBtn: 'ثبت افزایش مبلغ',
    newTotalRemaining: 'مانده کل جدید بدهی',
    newDebtTitle: 'ثبت بدهی یا طلب جدید',
    debtTypeLabel: 'نوع طلب یا بدهی',
    receivableOption: 'طلب (دیگران به من بدهکارند)',
    payableOption: 'بدهی (من به دیگران بدهکارم)',
    originTypeLabel: 'ماهیت ایجاد طلب',
    originCashOutflow: 'خرید از حساب بانکی (پرداخت مستقیم)',
    originCashOutflowDesc: 'برای او خریدی انجام داده‌اید و اکنون از حساب شما کسر می‌شود.',
    originServiceIncome: 'انجام کار و خدمات (درآمد معوق)',
    originServiceIncomeDesc: 'کاری برای او انجام داده‌اید؛ اکنون پولی از حسابتان کم نمی‌شود ولی پس از وصول، خودکار درآمد ثبت می‌شود.',
    incomeCategoryLabel: 'دسته‌بندی درآمد مرتبط',
    contactNameLabel: 'نام شخص یا طرف حساب',
    contactPhoneLabel: 'شماره تماس (اختیاری)',
    debtAmountLabel: 'مبلغ اولیه (کیلوتومان)',
    sourceAccountLabel: 'کارت بانکی مبدا',
    saveDebtBtn: 'ثبت قطعی طلب / بدهی',
    debtCreatedSuccess: 'طلب یا بدهی با موفقیت ثبت شد!',
    serviceIncomeBadge: 'درآمد خدمات',
    directOutflowBadge: 'کسر مستقیم',

    // Toast notices
    txCreatedSuccess: 'تراکنش با تراز اتمیک دوطرفه ثبت شد!',
    debtSettledSuccess: 'تسویه ثبت شد و تراز کارت بانکی به‌روزرسانی گردید.',
    accountCreatedSuccess: 'کارت بانکی جدید با موفقیت اضافه شد.',
    txDeletedSuccess: 'تراکنش با موفقیت حذف شد و تراز لجر به‌روز شد.',

    // Auth Modal & Session
    authSignIn: 'ورود به حساب',
    authSignUp: 'ایجاد حساب جدید',
    authWelcomeBack: 'خوش آمدید',
    authCreateAccountTitle: 'خوش آمدید به فین‌فلو',
    authSubtitleSignIn: 'ورود به مرکز فرماندهی مالی شخصی',
    authSubtitleSignUp: 'حسابداری دوطرفه شخصی با تقویم جلالی و واحد کیلوتومان',
    authIdentifierLabel: 'ایمیل یا نام کاربری',
    authIdentifierPlaceholder: 'ایمیل یا نام کاربری خود را وارد کنید',
    authEmailLabel: 'آدرس ایمیل',
    authEmailPlaceholder: 'user@finflow.ir',
    authFullNameLabel: 'نام و نام خانوادگی',
    authFullNamePlaceholder: 'مثلاً: امیرحسین',
    authPasswordLabel: 'رمز عبور',
    authPasswordPlaceholder: 'رمز عبور را وارد کنید',
    authConfirmPasswordLabel: 'تکرار رمز عبور',
    authConfirmPasswordPlaceholder: 'رمز عبور را دوباره وارد کنید',
    authShowPassword: 'نمایش رمز عبور',
    authHidePassword: 'پنهان کردن رمز عبور',
    authPasswordHint: 'حداقل ۸ کاراکتر (حداکثر ۷۲ بایت UTF-8)',
    authInvalidEmailError: 'یک ایمیل معتبر وارد کنید',
    authPasswordBlankError: 'رمز عبور نمی‌تواند خالی یا فقط شامل فاصله باشد',
    authPasswordMinLengthError: 'رمز عبور باید حداقل ۸ کاراکتر باشد',
    authPasswordMaxBytesError: 'طول رمز عبور نباید بیش از ۷۲ بایت UTF-8 باشد',
    authPasswordMismatchError: 'رمز عبور و تکرار آن یکسان نیستند',
    authSignInBtn: 'ورود به فین‌فلو',
    authSignUpBtn: 'ساخت حساب و شروع',
    authSigningIn: 'در حال ورود...',
    authCreatingAccount: 'در حال ایجاد حساب...',
    authLogout: 'خروج',
    authSessionExpired: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.',
    authSelfHostedBadge: 'لجر دوطرفه شخصی · بدون ردیابی و تله‌متری',
    authTrustDoubleEntry: 'دفتر کل دوطرفه با تقویم جلالی و واحد دقیق کیلوتومان',
    authTrustSmsPrivacy: 'متن پیامک بانکی بدون نیاز به رمز بانک فقط در حساب خودتان پردازش می‌شود',
    authTrustZeroTelemetry: 'ذخیره‌سازی اختصاصی و خصوصی بدون تبلیغات یا ردیاب شخص ثالث',

    // Onboarding (Zero Accounts)
    onboardingTitle: 'راه‌اندازی دفتر کل',
    onboardingDesc: 'برای شروع ثبت موجودی و جریان نقدینگی، اولین کارت بانکی یا کیف پول نقد خود را اضافه کنید.',
    onboardingStep1Title: 'افزودن اولین کارت یا کیف پول',
    onboardingStep1Desc: 'یک حساب بانکی یا کیف پول نقد با موجودی فعلی بسازید',
    onboardingStep1Cta: 'افزودن کارت یا حساب',
    onboardingStep2Title: 'ثبت سریع یا چسباندن پیامک بانکی',
    onboardingStep2Desc: 'با کلید N تراکنش ثبت کنید یا متن پیامک بانک را بدون وارد کردن رمز بانکی پردازش کنید',
    onboardingNoAccountsYet: 'هنوز حسابی ثبت نشده است',

    // Account Settings Modal
    accountSettingsBtn: 'تنظیمات حساب',
    accountSettingsTitle: 'تنظیمات حساب کاربری',
    accountSettingsTabProfile: 'پروفایل',
    accountSettingsTabPassword: 'تغییر رمز عبور',
    accountProfileEmailLabel: 'ایمیل',
    accountProfileUsernameLabel: 'نام کاربری',
    accountProfileSaveBtn: 'ذخیره پروفایل',
    accountProfileSaving: 'در حال ذخیره...',
    accountProfileSuccess: 'پروفایل به‌روزرسانی شد',
    accountCurrentPasswordLabel: 'رمز عبور فعلی',
    accountNewPasswordLabel: 'رمز عبور جدید',
    accountConfirmNewPasswordLabel: 'تکرار رمز عبور جدید',
    accountChangePasswordBtn: 'به‌روزرسانی رمز عبور',
    accountChangingPassword: 'در حال به‌روزرسانی...',
    accountCurrentPasswordRequired: 'رمز عبور فعلی را وارد کنید',
    accountPasswordSameError: 'رمز عبور جدید نباید با رمز عبور فعلی یکسان باشد',
    accountPasswordOtherDevicesNotice: 'با تغییر رمز عبور، نشست این دستگاه فعال می‌ماند و تمام دستگاه‌های دیگر خارج می‌شوند.',
    accountPasswordChangedSuccess: 'رمز عبور تغییر کرد و نشست سایر دستگاه‌ها بسته شد.',

    // Edit Transaction Modal
    editTxTitle: 'ویرایش تراکنش ثبت‌شده',
    editTxTooltip: 'ویرایش تراکنش',
    editTxSaveBtn: 'ذخیره تغییرات',
    editTxUpdating: 'در حال به‌روزرسانی...',
    editTxSuccess: 'تراکنش به‌صورت اتمیک ویرایش و تراز حساب‌ها همگام‌سازی شد!',
    editTxNonEditableBadge: 'ساختاری / قفل‌شده',
    editTxNonEditableReason: 'تراکنش‌های باطل‌شده، تسویه بدهی و اسناد سرمایه اولیه یا وام قابل ویرایش مستقیم نیستند.',
    editTxVoidedBadge: 'باطل‌شده',
    editTxTypeTransfer: 'انتقال حساب',
    editTxFromAccount: 'از حساب مبدأ',
    editTxToAccount: 'به حساب مقصد',

    // Category Drill Drawer
    drillTitle: 'جزئیات دسته‌بندی',
    drillTotalSpent: 'مجموع ماه',
    drillTxCount: 'تعداد تراکنش',
    drillBudgetUsage: 'مصرف بودجه',
    drillBudgetCap: 'سقف ماهانه',
    drillNoBudget: 'برای این دسته‌بندی سقف بودجه تعیین نشده است',
    drillTransactionsTitle: 'تراکنش‌های دسته‌بندی',
    drillEmpty: 'هیچ تراکنشی برای این دسته‌بندی در ماه انتخاب‌شده ثبت نشده است.',
    drillLoading: 'در حال دریافت جزئیات دسته‌بندی...',
    drillClose: 'بستن',

    // Heatmap Day Inspector
    dayInspectorTitle: 'بررسی تراکنش‌های روز',
    dayInspectorIncome: 'درآمد روز',
    dayInspectorExpense: 'هزینه روز',
    dayInspectorNet: 'خالص روز',
    dayInspectorTxTitle: 'تراکنش‌های این روز',
    dayInspectorEmpty: 'هیچ تراکنشی در این روز ثبت نشده است.',
    dayInspectorLoading: 'در حال دریافت تراکنش‌های روز...',
    dayInspectorInspectBtn: 'مشاهده جزئیات روز',

    // Budgets Cap Editor
    budgetCapsTitle: 'سقف بودجه ماهانه دسته‌بندی‌ها',
    budgetCapsDesc: 'تعیین سقف هزینه برای هر دسته‌بندی مخارج در ماه شمسی انتخاب‌شده',
    budgetTotalBudgeted: 'مجموع بودجه تخصیص‌یافته',
    budgetSetCap: 'تعیین سقف',
    budgetEditCap: 'ویرایش سقف',
    budgetSaveCap: 'ذخیره سقف',
    budgetSavingCap: 'در حال ذخیره...',
    budgetCapPlaceholder: 'مبلغ به کیلوتومان (مثلاً ۵۰۰۰)',
    budgetCapSavedSuccess: 'سقف بودجه ماهانه با موفقیت ذخیره شد!',
    budgetNoCapSet: 'بدون سقف',
    budgetExpenseCategories: 'دسته‌بندی‌های هزینه',
    budgetSpentLabel: 'هزینه‌شده',
    budgetCapLabel: 'سقف بودجه',

    // Quick Entry Chips & Overview Monthly KPIs
    quickChipClear: 'پاک کردن',
    quickAmountTip: 'راهنما: برای مبالغ بالای ۱۰ میلیون تومان عدد >= ۱۰,۰۰۰ کیلوتومان وارد کنید (۱ کیلوتومان = ۱,۰۰۰ تومان)',
    dateToday: 'امروز',
    dateYesterday: 'دیروز',
    dateCustom: 'تاریخ دلخواه',
    smsPasteBtn: 'پیامک بانک',
    smsParseAndFill: 'پردازش و پرکردن',
    newCategoryTile: 'جدید',
    newCategoryShort: 'دسته جدید',
    typeTransfer: 'انتقال',
    fromAccountLabel: 'از حساب مبدأ',
    toAccountLabel: 'به حساب مقصد',
    selectDestinationAccount: 'انتخاب حساب مقصد...',
    amountEquivalentToman: 'تومان',
    customDateJalaliLabel: 'تاریخ شمسی',
    customDateGregorianLabel: 'تاریخ میلادی',
    monthlyNetSavings: 'پس‌انداز خالص ماه',
    monthlyNetSavingsDesc: 'درآمد ماهانه منهای مخارج ماهانه',
    monthlyTxCount: 'تعداد تراکنش ماه',

    // Alert Center
    alertsTitle: 'مرکز هشدارها',
    alertsEmptyTitle: 'همه چیز مرتب است',
    alertsEmptyDesc: 'در حال حاضر هشدار فعالی برای بودجه، قرض یا هزینه غیرعادی وجود ندارد.',
    alertsUnreadBadgeLabel: '{count} هشدار خوانده‌نشده',
    alertsBellLabel: 'باز کردن مرکز هشدارها',
    alertsMarkRead: 'خوانده شد',
    alertsDismiss: 'بستن',
    alertsMarkAllRead: 'خواندن همه',
    alertsUpdateError: 'به‌روزرسانی وضعیت هشدار انجام نشد. دوباره تلاش کنید.',
    alertsMarkedAllSuccess: 'همه هشدارها به عنوان خوانده‌شده ثبت شدند.',
    alertsClose: 'بستن پنجره هشدارها',
    alertsUnreadCount: '{count} خوانده‌نشده',
    alertBudgetExceededTitle: 'تجاوز از بودجه {category}',
    alertBudgetExceededMsg: 'مصرف این ماه ({spent}) به {pct}٪ از بودجه ({budget}) رسیده است.',
    alertBudgetWarningTitle: 'هشدار بودجه {category}',
    alertBudgetWarningMsg: 'مصرف این ماه ({spent}) به {pct}٪ از بودجه ({budget}) رسیده است.',
    alertDebtOverdueTitle: 'سررسید گذشته {noun}: {contact}',
    alertDebtOverdueMsg: '{days} روز از سررسید گذشته؛ مبلغ باقی‌مانده {amount}.',
    alertDebtDueSoonTitle: 'نزدیک به سررسید {noun}: {contact}',
    alertDebtDueSoonTodayMsg: 'موعد تسویه: امروز؛ مبلغ باقی‌مانده {amount}.',
    alertDebtDueSoonMsg: 'موعد تسویه: {days} روز دیگر؛ مبلغ باقی‌مانده {amount}.',
    alertDebtPayableNoun: 'بدهی',
    alertDebtReceivableNoun: 'طلب',
    alertOutlierTitle: 'هزینه غیرعادی در {category}',
    alertOutlierMsg: 'مبلغ {amount} ({multiplier} برابر میانه، {pct}٪ هزینه ماه).',
    alertOutlierFallbackCategory: 'سایر',

    // Error Resilience & Offline States
    errorBoundaryTitle: 'خطای غیرمنتظره در رابط کاربری',
    errorBoundaryDesc: 'در نمایش این بخش مشکلی پیش آمد. اطلاعات ثبت‌شده شما در دفتر کل محفوظ است.',
    errorBoundaryTryAgain: 'تلاش مجدد',
    errorBoundaryReload: 'بارگذاری مجدد صفحه',
    offlineBannerText: 'اتصال اینترنت قطع است. آخرین اطلاعات ذخیره‌شده نمایش داده می‌شود.',
    partialErrorBannerText: 'به‌روزرسانی {count} بخش ناموفق بود. آخرین اطلاعات موجود نمایش داده می‌شود.',
    retryBtn: 'تلاش مجدد',
    ledgerUnavailable: 'نامشخص',
    dataUnavailableShort: '—',
    confirmModalTitle: 'تأیید عملیات',
    confirmModalConfirm: 'حذف',
    confirmModalCancel: 'انصراف',
    txDeletedError: 'حذف تراکنش انجام نشد. دوباره تلاش کنید.',

    // Footer
    footerText: 'فین‌فلو — سیستم مدیریت دارایی و دفتر کل دوطرفه با تقویم خورشیدی',
  },
};
