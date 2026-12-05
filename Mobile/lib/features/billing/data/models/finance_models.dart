// Finance models (Task 14.2) — allocations, balances, unapplied funds.

class AllocationModel {
  AllocationModel({
    required this.id,
    required this.paymentTransactionId,
    required this.invoiceId,
    required this.amountAllocated,
    required this.currency,
    required this.status,
    this.invoiceNumber,
  });

  final String id;
  final String paymentTransactionId;
  final String invoiceId;
  final num amountAllocated;
  final String currency;
  final String status;
  final String? invoiceNumber;

  bool get isActive => status == 'active';

  factory AllocationModel.fromJson(Map<String, dynamic> json) {
    return AllocationModel(
      id: json['id'] as String,
      paymentTransactionId: json['paymentTransactionId'] as String,
      invoiceId: json['invoiceId'] as String,
      amountAllocated: (json['amountAllocated'] as num?) ?? 0,
      currency: json['currency'] as String? ?? 'KES',
      status: json['status'] as String? ?? 'active',
      invoiceNumber: json['invoiceNumber'] as String?,
    );
  }
}

class InvoiceSummaryModel {
  InvoiceSummaryModel({
    required this.invoiceId,
    required this.invoiceNumber,
    required this.status,
    required this.currency,
    required this.total,
    required this.allocated,
    required this.derivedOutstanding,
    required this.balanced,
  });

  final String invoiceId;
  final String invoiceNumber;
  final String status;
  final String currency;
  final num total;
  final num allocated;
  final num derivedOutstanding;
  final bool balanced;

  factory InvoiceSummaryModel.fromJson(Map<String, dynamic> json) {
    return InvoiceSummaryModel(
      invoiceId: json['invoiceId'] as String,
      invoiceNumber: json['invoiceNumber'] as String? ?? '',
      status: json['status'] as String? ?? '',
      currency: json['currency'] as String? ?? 'KES',
      total: (json['total'] as num?) ?? 0,
      allocated: (json['allocated'] as num?) ?? 0,
      derivedOutstanding: (json['derivedOutstanding'] as num?) ?? 0,
      balanced: json['balanced'] as bool? ?? false,
    );
  }
}

class UnappliedFundModel {
  UnappliedFundModel({required this.tenantId, required this.currency, required this.amount});
  final String? tenantId;
  final String currency;
  final num amount;

  factory UnappliedFundModel.fromJson(Map<String, dynamic> json) {
    return UnappliedFundModel(
      tenantId: json['tenantId'] as String?,
      currency: json['currency'] as String? ?? 'KES',
      amount: (json['amount'] as num?) ?? 0,
    );
  }
}

class AllocationResultModel {
  AllocationResultModel({required this.allocationId, required this.created, required this.allocated});
  final String allocationId;
  final bool created;
  final num allocated;

  factory AllocationResultModel.fromJson(Map<String, dynamic> json) {
    return AllocationResultModel(
      allocationId: json['allocationId'] as String,
      created: json['created'] as bool? ?? false,
      allocated: (json['allocated'] as num?) ?? 0,
    );
  }
}