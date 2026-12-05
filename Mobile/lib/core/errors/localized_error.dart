import '../../l10n/generated/app_localizations.dart';
import 'app_exceptions.dart';

/// Maps a stable backend error code to a localized message (Task 16.5).
///
/// The backend remains authoritative: known machine-readable codes get a
/// localized message, while unknown errors preserve the server-provided detail
/// (or the exception's own message). Arbitrary English message strings are
/// never parsed to guess meaning.
String localizedErrorMessage(AppLocalizations l10n, Object error) {
  if (error is AppException) {
    switch (error.code) {
      case 'VALIDATION_ERROR':
      case 'VALIDATION_FAILED':
        return l10n.errValidation;
      case 'NOT_FOUND':
        return l10n.errNotFound;
      case 'FORBIDDEN':
      case 'INSUFFICIENT_PROPERTY_ACCESS':
        return l10n.errForbidden;
      case 'UNAUTHORIZED':
        return l10n.errUnauthorized;
      case 'CONFLICT':
      case 'DUPLICATE':
        return l10n.errConflict;
      case 'RATE_LIMITED':
        return l10n.errRateLimited;
    }
    if (error.message.trim().isNotEmpty) return error.message;
    return l10n.errGeneric;
  }
  final text = error.toString().trim();
  return text.isEmpty ? l10n.errGeneric : text;
}