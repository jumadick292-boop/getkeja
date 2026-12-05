// Reconciliation & receipt models (Task 14.3).

class ReconciliationBatchModel {
  ReconciliationBatchModel({
    required this.id,
    required this.provider,
    required this.status,
    required this.totalRecords,
    required this.matchedRecords,
    required this.unmatchedRecords,
    required this.exceptionRecords,
  });
  final String id;
  final String provider;
  final String status;
  final num totalRecords;
  final num matchedRecords;
  final num unmatchedRecords;
  final num exceptionRecords;

  factory ReconciliationBatchModel.fromJson(Map<String, dynamic> json) =>
      ReconciliationBatchModel(
        id: json['id'] as String,
        provider: json['provider'] as String? ?? '',
        status: json['status'] as String? ?? 'pending',
        totalRecords: (json['totalRecords'] as num?) ?? 0,
        matchedRecords: (json['matchedRecords'] as num?) ?? 0,
        unmatchedRecords: (json['unmatchedRecords'] as num?) ?? 0,
        exceptionRecords: (json['exceptionRecords'] as num?) ?? 0,
      );
}

class ReconciliationExceptionModel {
  ReconciliationExceptionModel({
    required this.id,
    required this.type,
    required this.severity,
    required this.status,
    this.reason,
  });
  final String id;
  final String type;
  final String severity;
  final String status;
  final String? reason;

  factory ReconciliationExceptionModel.fromJson(Map<String, dynamic> json) =>
      ReconciliationExceptionModel(
        id: json['id'] as String,
        type: json['type'] as String? ?? '',
        severity: json['severity'] as String? ?? 'medium',
        status: json['status'] as String? ?? 'open',
        reason: json['reason'] as String?,
      );
}

class ReceiptAllocationModel {
  ReceiptAllocationModel({required this.invoiceId, required this.amountAllocated, this.invoiceNumber});
  final String invoiceId;
  final num amountAllocated;
  final String? invoiceNumber;

  factory ReceiptAllocationModel.fromJson(Map<String, dynamic> json) =>
      ReceiptAllocationModel(
        invoiceId: json['invoiceId'] as String,
        amountAllocated: (json['amountAllocated'] as num?) ?? 0,
        invoiceNumber: json['invoiceNumber'] as String?,
      );
}

class ReceiptModel {
  ReceiptModel({
    required this.id,
    required this.receiptNumber,
    required this.amount,
    required this.currency,
    required this.status,
    required this.amountAllocated,
    required this.unapplied,
    required this.allocations,
  });
  final String id;
  final String receiptNumber;
  final num amount;
  final String currency;
  final String status;
  final num amountAllocated;
  final num unapplied;
  final List<ReceiptAllocationModel> allocations;

  factory ReceiptModel.fromJson(Map<String, dynamic> json) => ReceiptModel(
        id: json['id'] as String,
        receiptNumber: json['receiptNumber'] as String? ?? '',
        amount: (json['amount'] as num?) ?? 0,
        currency: json['currency'] as String? ?? 'KES',
        status: json['status'] as String? ?? 'issued',
        amountAllocated: (json['amountAllocated'] as num?) ?? 0,
        unapplied: (json['unapplied'] as num?) ?? 0,
        allocations: (json['allocations'] as List<dynamic>? ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(ReceiptAllocationModel.fromJson)
            .toList(growable: false),
      );
}