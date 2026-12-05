// Property-to-RMS conversion logic (Task 15.8).
//
// Pure functions mirroring the backend guarantees so the Flutter operational
// UI can gate actions and present terms correctly without a device:
//  - advertised pricing never becomes contractual rent (Phase H),
//  - only owners / property_manager / letting_agent may manage applications
//    and trigger tenancy conversion; caretakers and unrelated users may not
//    (Phase F),
//  - conversion is a hand-off to RMS: the app never edits tenancy, deposit,
//    invoice or payment records directly (Phase D/E).

/// Assignment types that count as application-review / conversion authority.
/// Mirrors the backend APPROVAL_ASSIGNMENT_TYPES (caretaker excluded).
const Set<String> approvalAssignmentTypes = <String>{
  'property_manager',
  'letting_agent',
};

/// Whether a user with [assignmentTypes] (and optional [isOwner]) may manage
/// rental applications and initiate the RMS tenancy conversion.
bool canManageApplications({
  required Set<String> assignmentTypes,
  bool isOwner = false,
}) {
  if (isOwner) return true;
  return assignmentTypes.any(approvalAssignmentTypes.contains);
}

/// The contractual rent to create a tenancy with.
///
/// Contractual terms come ONLY from the approved (or, failing that, proposed)
/// amount. The advertised listing price is never used, even when no approval
/// amount is present — it must not silently become a binding rent.
double? contractualRent({
  double? approvedRent,
  double? proposedRent,
  double? advertisedRent,
}) {
  if (approvedRent != null) return approvedRent;
  if (proposedRent != null) return proposedRent;
  // Advertised rent is intentionally ignored for contractual purposes.
  return null;
}

/// Whether the deposit should be considered paid at conversion time. A new
/// tenancy always starts with the deposit UNPAID; payment is recorded later
/// through the financial workflow, never at conversion.
bool depositPaidAtConversion() => false;

/// The tenancy status a freshly converted application receives in RMS.
String initialTenancyStatus() => 'active';

/// Whether a conversion result represents a no-op retry (idempotent hand-off).
bool isIdempotentRetry({required bool alreadyOnboarded}) => alreadyOnboarded;