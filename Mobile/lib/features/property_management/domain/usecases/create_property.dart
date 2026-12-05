library features.property_management.domain.usecases.create_property;

import '../entities/property.dart';
import '../repositories/property_repository.dart';

class CreateProperty {
  CreateProperty(this._repository);

  final PropertyRepository _repository;

  Future<Property> call({
    required String title,
    required String propertyType,
    required String address,
    required String city,
    required String county,
    String? description,
    String? country,
    int? totalUnits,
    String? status,
    double? latitude,
    double? longitude,
    String? listingIntent,
    String? marketCategory,
    String? propertyTypeKey,
    String? intendedAudience,
    Map<String, dynamic>? residentialDetails,
    Map<String, dynamic>? commercialDetails,
    Map<String, dynamic>? studentDetails,
    Map<String, dynamic>? shortStayDetails,
    Map<String, dynamic>? landDetails,
  }) {
    return _repository.createProperty(
      title: title,
      propertyType: propertyType,
      address: address,
      city: city,
      county: county,
      description: description,
      country: country,
      totalUnits: totalUnits,
      status: status,
      latitude: latitude,
      longitude: longitude,
      listingIntent: listingIntent,
      marketCategory: marketCategory,
      propertyTypeKey: propertyTypeKey,
      intendedAudience: intendedAudience,
      residentialDetails: residentialDetails,
      commercialDetails: commercialDetails,
      studentDetails: studentDetails,
      shortStayDetails: shortStayDetails,
      landDetails: landDetails,
    );
  }
}
