import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/enquiry_card.dart';

void main() {
  testWidgets('renders renter avatar without a BoxDecoration assertion', (
    tester,
  ) async {
    const enquiry = PropertyEnquiry(
      id: 'enquiry-1',
      propertyId: 'property-1',
      prospectiveRenterName: 'Alex Renter',
      prospectiveRenterPhone: '+254700000000',
      enquirySource: 'website',
      status: 'new',
    );

    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: EnquiryCard(enquiry: enquiry)),
      ),
    );

    expect(tester.takeException(), isNull);
    expect(find.text('A'), findsOneWidget);
    expect(find.text('Alex Renter'), findsOneWidget);
  });
}
