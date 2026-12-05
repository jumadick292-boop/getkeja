// Arrears & debt management models (Task 14.4).

class ArrearsAgeingBucketModel {
  ArrearsAgeingBucketModel({
    required this.category,
    required this.label,
    required this.currency,
    required this.amount,
    required this.count,
  });
  final String category;
  final String label;
  final String currency;
  final num amount;
  final num count;

  factory ArrearsAgeingBucketModel.fromJson(Map<String, dynamic> json) =>
      ArrearsAgeingBucketModel(
        category: json['category'] as String? ?? '',
        label: json['label'] as String? ?? '',
        currency: json['currency'] as String? ?? 'KES',
        amount: (json['amount'] as num?) ?? 0,
        count: (json['count'] as num?) ?? 0,
      );
}

class ArrearsCurrencyTotalModel {
  ArrearsCurrencyTotalModel({
    required this.currency,
    required this.totalOutstanding,
    required this.count,
  });
  final String currency;
  final num totalOutstanding;
  final num count;

  factory ArrearsCurrencyTotalModel.fromJson(Map<String, dynamic> json) =>
      ArrearsCurrencyTotalModel(
        currency: json['currency'] as String? ?? 'KES',
        totalOutstanding: (json['totalOutstanding'] as num?) ?? 0,
        count: (json['count'] as num?) ?? 0,
      );
}

class ArrearsSummaryModel {
  ArrearsSummaryModel({
    required this.totalOutstanding,
    required this.byCurrency,
    required this.byAgeing,
    required this.partiallyPaid,
    required this.disputed,
    required this.affectedTenants,
    required this.affectedProperties,
  });
  final num totalOutstanding;
  final List<ArrearsCurrencyTotalModel> byCurrency;
  final List<ArrearsAgeingBucketModel> byAgeing;
  final num partiallyPaid;
  final num disputed;
  final num affectedTenants;
  final num affectedProperties;

  factory ArrearsSummaryModel.fromJson(Map<String, dynamic> json) =>
      ArrearsSummaryModel(
        totalOutstanding: (json['totalOutstanding'] as num?) ?? 0,
        byCurrency: (json['byCurrency'] as List<dynamic>? ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(ArrearsCurrencyTotalModel.fromJson)
            .toList(growable: false),
        byAgeing: (json['byAgeing'] as List<dynamic>? ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(ArrearsAgeingBucketModel.fromJson)
            .toList(growable: false),
        partiallyPaid: (json['partiallyPaid'] as num?) ?? 0,
        disputed: (json['disputed'] as num?) ?? 0,
        affectedTenants: (json['affectedTenants'] as num?) ?? 0,
        affectedProperties: (json['affectedProperties'] as num?) ?? 0,
      );
}

class ArrearsInvoiceModel {
  ArrearsInvoiceModel({
    required this.id,
    required this.invoiceNumber,
    required this.propertyId,
    required this.status,
    required this.currency,
    required this.dueDate,
    required this.totalAmount,
    required this.amountOutstanding,
    required this.daysOverdue,
    required this.category,
  });
  final String id;
  final String invoiceNumber;
  final String propertyId;
  final String status;
  final String currency;
  final String dueDate;
  final num totalAmount;
  final num amountOutstanding;
  final num daysOverdue;
  final String category;

  factory ArrearsInvoiceModel.fromJson(Map<String, dynamic> json) =>
      ArrearsInvoiceModel(
        id: json['id'] as String,
        invoiceNumber: json['invoiceNumber'] as String? ?? '',
        propertyId: json['propertyId'] as String? ?? '',
        status: json['status'] as String? ?? '',
        currency: json['currency'] as String? ?? 'KES',
        dueDate: json['dueDate'] as String? ?? '',
        totalAmount: (json['totalAmount'] as num?) ?? 0,
        amountOutstanding: (json['amountOutstanding'] as num?) ?? 0,
        daysOverdue: (json['daysOverdue'] as num?) ?? 0,
        category: json['category'] as String? ?? '',
      );
}

class ArrearsPromiseModel {
  ArrearsPromiseModel({
    required this.id,
    required this.amount,
    required this.currency,
    required this.expectedDate,
    required this.status,
    required this.fulfilment,
    required this.fulfilledAmount,
  });
  final String id;
  final num amount;
  final String currency;
  final String expectedDate;
  final String status;
  final String fulfilment;
  final num fulfilledAmount;

  factory ArrearsPromiseModel.fromJson(Map<String, dynamic> json) =>
      ArrearsPromiseModel(
        id: json['id'] as String,
        amount: (json['amount'] as num?) ?? 0,
        currency: json['currency'] as String? ?? 'KES',
        expectedDate: json['expectedDate'] as String? ?? '',
        status: json['status'] as String? ?? 'pending',
        fulfilment: json['fulfilment'] as String? ?? 'unfulfilled',
        fulfilledAmount: (json['fulfilledAmount'] as num?) ?? 0,
      );
}

class ArrearsDisputeModel {
  ArrearsDisputeModel({
    required this.id,
    required this.reasonCategory,
    required this.status,
    required this.explanation,
  });
  final String id;
  final String reasonCategory;
  final String status;
  final String explanation;

  factory ArrearsDisputeModel.fromJson(Map<String, dynamic> json) =>
      ArrearsDisputeModel(
        id: json['id'] as String,
        reasonCategory: json['reasonCategory'] as String? ?? '',
        status: json['status'] as String? ?? 'submitted',
        explanation: json['explanation'] as String? ?? '',
      );
}

class ArrearsAllocationModel {
  ArrearsAllocationModel({required this.amountAllocated, this.invoiceNumber});
  final num amountAllocated;
  final String? invoiceNumber;

  factory ArrearsAllocationModel.fromJson(Map<String, dynamic> json) =>
      ArrearsAllocationModel(
        amountAllocated: (json['amountAllocated'] as num?) ?? 0,
        invoiceNumber: json['invoiceNumber'] as String?,
      );
}

class ArrearsReminderModel {
  ArrearsReminderModel({
    required this.id,
    required this.milestone,
    required this.status,
  });
  final String id;
  final String milestone;
  final String status;

  factory ArrearsReminderModel.fromJson(Map<String, dynamic> json) =>
      ArrearsReminderModel(
        id: json['id'] as String,
        milestone: json['milestone'] as String? ?? '',
        status: json['status'] as String? ?? 'pending',
      );
}

class ArrearsInvoiceDetailModel {
  ArrearsInvoiceDetailModel({
    required this.invoice,
    required this.promises,
    required this.disputes,
    required this.allocations,
  });
  final ArrearsInvoiceModel invoice;
  final List<ArrearsPromiseModel> promises;
  final List<ArrearsDisputeModel> disputes;
  final List<ArrearsAllocationModel> allocations;

  factory ArrearsInvoiceDetailModel.fromJson(Map<String, dynamic> json) {
    final inv = json['invoice'];
    return ArrearsInvoiceDetailModel(
      invoice: ArrearsInvoiceModel.fromJson(
          inv is Map<String, dynamic> ? inv : <String, dynamic>{}),
      promises: (json['promises'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ArrearsPromiseModel.fromJson)
          .toList(growable: false),
      disputes: (json['disputes'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ArrearsDisputeModel.fromJson)
          .toList(growable: false),
      allocations: (json['allocations'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ArrearsAllocationModel.fromJson)
          .toList(growable: false),
    );
  }
}