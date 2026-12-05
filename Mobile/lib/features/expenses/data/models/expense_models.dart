// Property expenses models (Task 14.5).

class ExpenseModel {
  ExpenseModel({
    required this.id,
    required this.propertyId,
    required this.description,
    required this.amount,
    required this.currency,
    required this.status,
    required this.expenseDate,
    this.dueDate,
    this.categoryName,
    this.vendorName,
  });
  final String id;
  final String propertyId;
  final String description;
  final num amount;
  final String currency;
  final String status;
  final String expenseDate;
  final String? dueDate;
  final String? categoryName;
  final String? vendorName;

  factory ExpenseModel.fromJson(Map<String, dynamic> json) => ExpenseModel(
        id: json['id'] as String,
        propertyId: json['propertyId'] as String? ?? '',
        description: json['description'] as String? ?? '',
        amount: (json['amount'] as num?) ?? 0,
        currency: json['currency'] as String? ?? 'KES',
        status: json['status'] as String? ?? 'draft',
        expenseDate: json['expenseDate'] as String? ?? '',
        dueDate: json['dueDate'] as String?,
        categoryName: json['categoryName'] as String?,
        vendorName: json['vendorName'] as String?,
      );
}

class ExpensePaymentModel {
  ExpensePaymentModel({
    required this.id,
    required this.amount,
    required this.currency,
    required this.paymentMethod,
    required this.paymentDate,
    required this.status,
  });
  final String id;
  final num amount;
  final String currency;
  final String paymentMethod;
  final String paymentDate;
  final String status;

  factory ExpensePaymentModel.fromJson(Map<String, dynamic> json) => ExpensePaymentModel(
        id: json['id'] as String,
        amount: (json['amount'] as num?) ?? 0,
        currency: json['currency'] as String? ?? 'KES',
        paymentMethod: json['paymentMethod'] as String? ?? '',
        paymentDate: json['paymentDate'] as String? ?? '',
        status: json['status'] as String? ?? 'completed',
      );
}

class ExpenseDetailModel {
  ExpenseDetailModel({
    required this.expense,
    required this.payments,
    required this.totalPaid,
    required this.outstanding,
  });
  final ExpenseModel expense;
  final List<ExpensePaymentModel> payments;
  final num totalPaid;
  final num outstanding;

  factory ExpenseDetailModel.fromJson(Map<String, dynamic> json) {
    final e = json['expense'];
    return ExpenseDetailModel(
      expense: ExpenseModel.fromJson(e is Map<String, dynamic> ? e : <String, dynamic>{}),
      payments: (json['payments'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ExpensePaymentModel.fromJson)
          .toList(growable: false),
      totalPaid: (json['totalPaid'] as num?) ?? 0,
      outstanding: (json['outstanding'] as num?) ?? 0,
    );
  }
}

class ExpenseReportsModel {
  ExpenseReportsModel({required this.total, required this.paid, required this.outstanding});
  final num total;
  final num paid;
  final num outstanding;

  factory ExpenseReportsModel.fromJson(Map<String, dynamic> json) {
    final po = (json['paidOutstanding'] as List<dynamic>? ?? <dynamic>[])
        .whereType<Map<String, dynamic>>()
        .toList(growable: false);
    num t = 0, p = 0, o = 0;
    for (final r in po) {
      t += (r['total'] as num?) ?? 0;
      p += (r['paid'] as num?) ?? 0;
      o += (r['outstanding'] as num?) ?? 0;
    }
    return ExpenseReportsModel(total: t, paid: p, outstanding: o);
  }
}