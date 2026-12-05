import 'package:flutter_test/flutter_test.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations_en.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations_sw.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/google_sign_in_policy.dart';

void main() {
  group('classifyGoogleSignInException', () {
    test('treats user cancellation as a quiet cancellation outcome', () {
      const error = GoogleSignInException(
        code: GoogleSignInExceptionCode.canceled,
      );

      expect(
        classifyGoogleSignInException(error),
        GoogleSignInFailure.cancelled,
      );
    });

    test('classifies client and provider configuration errors safely', () {
      expect(
        classifyGoogleSignInException(
          const GoogleSignInException(
            code: GoogleSignInExceptionCode.clientConfigurationError,
          ),
        ),
        GoogleSignInFailure.misconfigured,
      );
      expect(
        classifyGoogleSignInException(
          const GoogleSignInException(
            code: GoogleSignInExceptionCode.providerConfigurationError,
          ),
        ),
        GoogleSignInFailure.providerUnavailable,
      );
    });

    test('localizes provider failures in English and Swahili', () {
      const failure = ServerException(
        message: 'provider details are not shown',
        code: 'GOOGLE_SIGN_IN_PROVIDERUNAVAILABLE',
      );

      expect(
        localizeGoogleSignInError(AppLocalizationsEn(), failure),
        contains('Google Play services'),
      );
      expect(
        localizeGoogleSignInError(AppLocalizationsSw(), failure),
        contains('Huduma za Google Play'),
      );
    });
  });
}
