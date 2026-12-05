import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/price_label_logic.dart';

String listingPriceLabel(
  ListingCardModel listing, {
  required String Function(num?) format,
}) {
  return _inventoryPriceLabel(
    pricing: listing.pricing,
    roomPrice: listing.roomPrice,
    roomPriceUnit: listing.roomPriceUnit,
    roomPriceFrequency: listing.roomPriceFrequency,
    bedPrice: listing.bedPrice,
    bedPriceUnit: listing.bedPriceUnit,
    rentAmount: listing.rentAmount,
    format: format,
  );
}

String savedListingPriceLabel(
  SavedListingModel listing, {
  required String Function(num?) format,
}) {
  return _inventoryPriceLabel(
    pricing: listing.pricing,
    roomPrice: listing.roomPrice,
    roomPriceUnit: listing.roomPriceUnit,
    roomPriceFrequency: listing.roomPriceFrequency,
    bedPrice: listing.bedPrice,
    bedPriceUnit: listing.bedPriceUnit,
    rentAmount: listing.rentAmount,
    format: format,
  );
}

String _inventoryPriceLabel({
  required StructuredPricing? pricing,
  required num? roomPrice,
  required String? roomPriceUnit,
  required String? roomPriceFrequency,
  required num? bedPrice,
  required String? bedPriceUnit,
  required num? rentAmount,
  required String Function(num?) format,
}) {
  return inventoryPriceLabel(
    pricing: pricing == null
        ? null
        : PriceLabelInput(
            amount: pricing.amount,
            priceBasis: pricing.priceBasis,
            priceFrequency: pricing.priceFrequency,
            negotiable: pricing.negotiable,
          ),
    roomPrice: roomPrice,
    roomPriceUnit: roomPriceUnit,
    roomPriceFrequency: roomPriceFrequency,
    bedPrice: bedPrice,
    bedPriceUnit: bedPriceUnit,
    rentAmount: rentAmount,
    format: format,
  );
}
