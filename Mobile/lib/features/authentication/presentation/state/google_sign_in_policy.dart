import 'package:google_sign_in/google_sign_in.dart';

import '../../../../core/errors/app_exceptions.dart';
import '../../../../l10n/generated/app_localizations.dart';

enum GoogleSignInFailure {
  cancelled,
  misconfigured,
  providerUnavailable,
  uiUnavailable,
  failed,
}

GoogleSignInFailure classifyGoogleSignInException(
  GoogleSignInException exception,
) => switch (exception.code) {
  GoogleSignInExceptionCode.canceled => GoogleSignInFailure.cancelled,
  GoogleSignInExceptionCode.clientConfigurationError =>
    GoogleSignInFailure.misconfigured,
  GoogleSignInExceptionCode.providerConfigurationError =>
    GoogleSignInFailure.providerUnavailable,
  GoogleSignInExceptionCode.uiUnavailable => GoogleSignInFailure.uiUnavailable,
  _ => GoogleSignInFailure.failed,
};

String localizeGoogleSignInError(AppLocalizations l10n, AppException error) =>
    switch (error.code) {
      'GOOGLE_SIGN_IN_UNAVAILABLE' => l10n.googleSignInUnavailable,
      'GOOGLE_SIGN_IN_MISCONFIGURED' => l10n.googleSignInMisconfigured,
      'GOOGLE_SIGN_IN_PROVIDERUNAVAILABLE' =>
        l10n.googlePlayServicesUnavailable,
      'GOOGLE_SIGN_IN_UIUNAVAILABLE' => l10n.googleSignInUiUnavailable,
      'GOOGLE_ID_TOKEN_MISSING' => l10n.googleIdentityTokenMissing,
      'GOOGLE_SIGN_IN_FAILED' => l10n.googleSignInFailed,
      _ => error.message,
    };
