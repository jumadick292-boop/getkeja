library features.property_management.domain.usecases.update_listing;

import '../entities/property.dart';
import '../repositories/property_repository.dart';

/// Updates an existing listing's fields and/or offering scope (Task 16.3).
class UpdateListing {
  UpdateListing(this._repository);

  final PropertyRepository _repository;

  Future<PropertyListing> call({
    required String listingId,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? title,
    String? description,
    double? rentAmount,
    double? depositAmount,
    DateTime? availableFrom,
    bool? furnished,
    String? petPolicy,
    bool? smokingAllowed,
    bool clearUnit = false,
    bool clearRoom = false,
    bool clearBed = false,
  }) {
    return _repository.updateListing(
      listingId: listingId,
      unitId: unitId,
      studentRoomId: studentRoomId,
      studentBedId: studentBedId,
      title: title,
      description: description,
      rentAmount: rentAmount,
      depositAmount: depositAmount,
      availableFrom: availableFrom,
      furnished: furnished,
      petPolicy: petPolicy,
      smokingAllowed: smokingAllowed,
      clearUnit: clearUnit,
      clearRoom: clearRoom,
      clearBed: clearBed,
    );
  }
}