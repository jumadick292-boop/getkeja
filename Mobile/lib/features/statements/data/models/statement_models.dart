// Landlord financial statement models (Task 14.6).

num _n(dynamic v) => (v is num) ? v : 0;

class StatementCurrencySection {
  StatementCurrencySection({
    required this.currency,
    required this.opening,
    required this.period,
    required this.closing,
  });
  final String currency;
  final Map<String, num> opening;
  final Map<String, num> period;
  final Map<String, num> closing;

  factory StatementCurrencySection.fromJson(Map<String, dynamic> j) {
    Map<String, num> m(dynamic x) => (x is Map)
        ? x.map((k, v) => MapEntry(k.toString(), _n(v)))
        : <String, num>{};
    return StatementCurrencySection(
      currency: j['currency'] as String? ?? 'KES',
      opening: m(j['opening']),
      period: m(j['period']),
      closing: m(j['closing']),
    );
  }
}

class StatementArrearsBucket {
  StatementArrearsBucket({required this.currency, required this.category, required this.label, required this.amount, required this.count});
  final String currency;
  final String category;
  final String label;
  final num amount;
  final int count;
  factory StatementArrearsBucket.fromJson(Map<String, dynamic> j) => StatementArrearsBucket(
        currency: j['currency'] as String? ?? '',
        category: j['category'] as String? ?? '',
        label: j['label'] as String? ?? '',
        amount: _n(j['amount']),
        count: (j['count'] as num?)?.toInt() ?? 0,
      );
}

class ReconCheckModel {
  ReconCheckModel({required this.name, required this.currency, required this.status, required this.difference});
  final String name;
  final String currency;
  final String status;
  final num difference;
  factory ReconCheckModel.fromJson(Map<String, dynamic> j) => ReconCheckModel(
        name: j['name'] as String? ?? '',
        currency: j['currency'] as String? ?? '',
        status: j['status'] as String? ?? 'balanced',
        difference: _n(j['difference']),
      );
}

class StatementTransactionModel {
  StatementTransactionModel({
    required this.date,
    required this.description,
    required this.category,
    required this.debit,
    required this.credit,
    required this.currency,
    required this.sourceType,
    required this.sourceId,
  });
  final String date;
  final String description;
  final String category;
  final num debit;
  final num credit;
  final String currency;
  final String sourceType;
  final String sourceId;
  factory StatementTransactionModel.fromJson(Map<String, dynamic> j) => StatementTransactionModel(
        date: j['date'] as String? ?? '',
        description: j['description'] as String? ?? '',
        category: j['category'] as String? ?? '',
        debit: _n(j['debit']),
        credit: _n(j['credit']),
        currency: j['currency'] as String? ?? '',
        sourceType: j['sourceType'] as String? ?? '',
        sourceId: j['sourceId'] as String? ?? '',
      );
}

class StatementSnapshot {
  StatementSnapshot({
    required this.reference,
    required this.scope,
    required this.propertyName,
    required this.periodStart,
    required this.periodEnd,
    required this.generatedAt,
    required this.status,
    required this.version,
    required this.currencies,
    required this.arrears,
    required this.reconStatus,
    required this.checks,
    required this.openExceptions,
    required this.transactions,
  });
  final String reference;
  final String scope;
  final String? propertyName;
  final String periodStart;
  final String periodEnd;
  final String generatedAt;
  final String status;
  final int version;
  final List<StatementCurrencySection> currencies;
  final List<StatementArrearsBucket> arrears;
  final String reconStatus;
  final List<ReconCheckModel> checks;
  final int openExceptions;
  final List<StatementTransactionModel> transactions;

  factory StatementSnapshot.fromJson(Map<String, dynamic> j) {
    final period = (j['period'] as Map?) ?? <dynamic, dynamic>{};
    final recon = (j['reconciliation'] as Map?) ?? <dynamic, dynamic>{};
    return StatementSnapshot(
      reference: j['reference'] as String? ?? '',
      scope: j['scope'] as String? ?? 'property',
      propertyName: j['propertyName'] as String?,
      periodStart: period['start'] as String? ?? '',
      periodEnd: period['endExclusive'] as String? ?? '',
      generatedAt: j['generatedAt'] as String? ?? '',
      status: j['status'] as String? ?? 'issued',
      version: (j['version'] as num?)?.toInt() ?? 1,
      currencies: (j['currencies'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(StatementCurrencySection.fromJson)
          .toList(growable: false),
      arrears: (j['arrears'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(StatementArrearsBucket.fromJson)
          .toList(growable: false),
      reconStatus: recon['status'] as String? ?? 'balanced',
      checks: (recon['checks'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ReconCheckModel.fromJson)
          .toList(growable: false),
      openExceptions: (recon['openExceptions'] as num?)?.toInt() ?? 0,
      transactions: (j['transactions'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(StatementTransactionModel.fromJson)
          .toList(growable: false),
    );
  }
}

class StatementSummary {
  StatementSummary({
    required this.id,
    required this.reference,
    required this.scope,
    required this.status,
    required this.version,
    required this.periodStart,
    required this.periodEnd,
    required this.reconciliationStatus,
    required this.generatedAt,
  });
  final String id;
  final String reference;
  final String scope;
  final String status;
  final int version;
  final String periodStart;
  final String periodEnd;
  final String reconciliationStatus;
  final String generatedAt;
  factory StatementSummary.fromJson(Map<String, dynamic> j) => StatementSummary(
        id: j['id'] as String? ?? '',
        reference: j['reference'] as String? ?? '',
        scope: j['scope'] as String? ?? 'property',
        status: j['status'] as String? ?? 'issued',
        version: (j['version'] as num?)?.toInt() ?? 1,
        periodStart: j['periodStart'] as String? ?? '',
        periodEnd: j['periodEnd'] as String? ?? '',
        reconciliationStatus: j['reconciliationStatus'] as String? ?? 'balanced',
        generatedAt: j['generatedAt'] as String? ?? '',
      );
}

class StatementDetail {
  StatementDetail({required this.id, required this.reference, required this.status, required this.version, required this.reconciliationStatus, required this.snapshot});
  final String id;
  final String reference;
  final String status;
  final int version;
  final String reconciliationStatus;
  final StatementSnapshot snapshot;
  factory StatementDetail.fromJson(Map<String, dynamic> j) => StatementDetail(
        id: j['id'] as String? ?? '',
        reference: j['reference'] as String? ?? '',
        status: j['status'] as String? ?? 'issued',
        version: (j['version'] as num?)?.toInt() ?? 1,
        reconciliationStatus: j['reconciliationStatus'] as String? ?? 'balanced',
        snapshot: StatementSnapshot.fromJson((j['snapshot'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{}),
      );
}

class StatementDashboard {
  StatementDashboard({
    required this.totals,
    required this.arrears,
    required this.byProperty,
    required this.topExpenseCategories,
    required this.reconciliation,
  });
  final List<Map<String, dynamic>> totals;
  final List<StatementArrearsBucket> arrears;
  final List<Map<String, dynamic>> byProperty;
  final List<Map<String, dynamic>> topExpenseCategories;
  final String reconciliation;
  factory StatementDashboard.fromJson(Map<String, dynamic> j) => StatementDashboard(
        totals: (j['totals'] as List<dynamic>? ?? <dynamic>[]).whereType<Map<String, dynamic>>().toList(growable: false),
        arrears: (j['arrears'] as List<dynamic>? ?? <dynamic>[]).whereType<Map<String, dynamic>>().map(StatementArrearsBucket.fromJson).toList(growable: false),
        byProperty: (j['byProperty'] as List<dynamic>? ?? <dynamic>[]).whereType<Map<String, dynamic>>().toList(growable: false),
        topExpenseCategories: (j['topExpenseCategories'] as List<dynamic>? ?? <dynamic>[]).whereType<Map<String, dynamic>>().toList(growable: false),
        reconciliation: j['reconciliation'] as String? ?? 'balanced',
      );
}