import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/documents/data/document_remote_datasource.dart';

final propertyDocumentsProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, propertyId) {
  return ref.watch(documentRemoteDataSourceProvider).list(propertyId: propertyId);
});

final tenancyDocumentsProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, tenancyId) {
  return ref.watch(documentRemoteDataSourceProvider).list(tenancyId: tenancyId);
});
