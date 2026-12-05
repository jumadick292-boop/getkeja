import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/entities/payment_models.dart';
import 'payment_provider.dart';

typedef DepositManagerFilters = ({
  String? propertyId,
  String? tenancyId,
  String? status,
});

final managedDepositsProvider =
    FutureProvider.family<List<DepositModel>, DepositManagerFilters>(
      (ref, filters) => ref
          .watch(paymentRepositoryProvider)
          .listManagedDeposits(
            propertyId: filters.propertyId,
            tenancyId: filters.tenancyId,
            status: filters.status,
          ),
    );

final depositDetailProvider = FutureProvider.family<DepositModel, String>(
  (ref, depositId) =>
      ref.watch(paymentRepositoryProvider).getDepositDetail(depositId),
);

final depositEligibilityProvider =
    FutureProvider.family<DepositEligibilityModel, String>(
      (ref, depositId) => ref
          .watch(paymentRepositoryProvider)
          .checkDepositEligibility(depositId),
    );
