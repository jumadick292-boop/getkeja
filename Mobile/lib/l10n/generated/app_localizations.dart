import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_sw.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('sw'),
  ];

  /// No description provided for @providerDiscoveryTitle.
  ///
  /// In en, this message translates to:
  /// **'Service providers'**
  String get providerDiscoveryTitle;

  /// No description provided for @providerDiscoveryServiceType.
  ///
  /// In en, this message translates to:
  /// **'Service type'**
  String get providerDiscoveryServiceType;

  /// No description provided for @providerDiscoveryCounty.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get providerDiscoveryCounty;

  /// No description provided for @providerDiscoveryCity.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get providerDiscoveryCity;

  /// No description provided for @providerDiscoverySearch.
  ///
  /// In en, this message translates to:
  /// **'Search providers or services'**
  String get providerDiscoverySearch;

  /// No description provided for @providerDiscoverySearchMinLength.
  ///
  /// In en, this message translates to:
  /// **'Search must be at least two characters.'**
  String get providerDiscoverySearchMinLength;

  /// No description provided for @providerDiscoverySortBy.
  ///
  /// In en, this message translates to:
  /// **'Sort by'**
  String get providerDiscoverySortBy;

  /// No description provided for @providerDiscoveryRecommended.
  ///
  /// In en, this message translates to:
  /// **'Recommended'**
  String get providerDiscoveryRecommended;

  /// No description provided for @providerDiscoveryNearest.
  ///
  /// In en, this message translates to:
  /// **'Nearest'**
  String get providerDiscoveryNearest;

  /// No description provided for @providerDiscoveryHighestRated.
  ///
  /// In en, this message translates to:
  /// **'Highest rated'**
  String get providerDiscoveryHighestRated;

  /// No description provided for @providerDiscoveryName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get providerDiscoveryName;

  /// No description provided for @providerDiscoveryMinimumRating.
  ///
  /// In en, this message translates to:
  /// **'Minimum rating'**
  String get providerDiscoveryMinimumRating;

  /// No description provided for @providerDiscoveryAnyRating.
  ///
  /// In en, this message translates to:
  /// **'Any rating'**
  String get providerDiscoveryAnyRating;

  /// No description provided for @providerDiscoveryFind.
  ///
  /// In en, this message translates to:
  /// **'Find providers'**
  String get providerDiscoveryFind;

  /// No description provided for @providerDiscoveryRequestTitle.
  ///
  /// In en, this message translates to:
  /// **'Request a service'**
  String get providerDiscoveryRequestTitle;

  /// No description provided for @providerDiscoveryRequestSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Browse services and request quotations'**
  String get providerDiscoveryRequestSubtitle;

  /// No description provided for @providerDiscoveryBrowseMarketplace.
  ///
  /// In en, this message translates to:
  /// **'Browse service marketplace'**
  String get providerDiscoveryBrowseMarketplace;

  /// No description provided for @providerDiscoveryResults.
  ///
  /// In en, this message translates to:
  /// **'Providers'**
  String get providerDiscoveryResults;

  /// No description provided for @providerDiscoveryEnterLocation.
  ///
  /// In en, this message translates to:
  /// **'Enter a county or city to find providers.'**
  String get providerDiscoveryEnterLocation;

  /// No description provided for @providerDiscoveryNoResults.
  ///
  /// In en, this message translates to:
  /// **'No providers matched these filters. Try another location or search.'**
  String get providerDiscoveryNoResults;

  /// No description provided for @providerDiscoveryGenericProvider.
  ///
  /// In en, this message translates to:
  /// **'Service provider'**
  String get providerDiscoveryGenericProvider;

  /// No description provided for @providerDiscoveryReviews.
  ///
  /// In en, this message translates to:
  /// **'reviews'**
  String get providerDiscoveryReviews;

  /// No description provided for @providerDiscoveryNoReviews.
  ///
  /// In en, this message translates to:
  /// **'No published reviews yet'**
  String get providerDiscoveryNoReviews;

  /// No description provided for @providerDiscoveryAvailabilityConfirm.
  ///
  /// In en, this message translates to:
  /// **'Availability to be confirmed'**
  String get providerDiscoveryAvailabilityConfirm;

  /// No description provided for @providerDiscoveryLoadError.
  ///
  /// In en, this message translates to:
  /// **'We could not load providers. Please try again.'**
  String get providerDiscoveryLoadError;

  /// No description provided for @providerDiscoveryRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get providerDiscoveryRetry;

  /// No description provided for @providerDiscoveryOfferings.
  ///
  /// In en, this message translates to:
  /// **'Published services'**
  String get providerDiscoveryOfferings;

  /// No description provided for @providerDiscoveryLoadMore.
  ///
  /// In en, this message translates to:
  /// **'Load more providers'**
  String get providerDiscoveryLoadMore;

  /// No description provided for @providerSelectOrganization.
  ///
  /// In en, this message translates to:
  /// **'Organization to use'**
  String get providerSelectOrganization;

  /// No description provided for @providerCreateOrganization.
  ///
  /// In en, this message translates to:
  /// **'Create a new organization'**
  String get providerCreateOrganization;

  /// No description provided for @providerPublicCallPhone.
  ///
  /// In en, this message translates to:
  /// **'Public call number'**
  String get providerPublicCallPhone;

  /// No description provided for @providerPublicCallEnabled.
  ///
  /// In en, this message translates to:
  /// **'Allow customers to call this number'**
  String get providerPublicCallEnabled;

  /// No description provided for @providerPublicCallHint.
  ///
  /// In en, this message translates to:
  /// **'Only this separate number is shown publicly. Your account phone stays private.'**
  String get providerPublicCallHint;

  /// No description provided for @providerMessage.
  ///
  /// In en, this message translates to:
  /// **'Message'**
  String get providerMessage;

  /// No description provided for @providerCall.
  ///
  /// In en, this message translates to:
  /// **'Call'**
  String get providerCall;

  /// No description provided for @providerVerified.
  ///
  /// In en, this message translates to:
  /// **'Verified profile'**
  String get providerVerified;

  /// No description provided for @providerIndividualVerified.
  ///
  /// In en, this message translates to:
  /// **'Verified individual provider'**
  String get providerIndividualVerified;

  /// No description provided for @providerOrganizationVerified.
  ///
  /// In en, this message translates to:
  /// **'Verified organization'**
  String get providerOrganizationVerified;

  /// No description provided for @organizationPublicCallEnabled.
  ///
  /// In en, this message translates to:
  /// **'Allow customers to call the organization'**
  String get organizationPublicCallEnabled;

  /// No description provided for @organizationPublicCallHint.
  ///
  /// In en, this message translates to:
  /// **'When enabled, customers can see and call this organization\'s business contact number.'**
  String get organizationPublicCallHint;

  /// No description provided for @providerMessageError.
  ///
  /// In en, this message translates to:
  /// **'Could not start a conversation. Please try again.'**
  String get providerMessageError;

  /// No description provided for @providerCallError.
  ///
  /// In en, this message translates to:
  /// **'The call could not be started.'**
  String get providerCallError;

  /// No description provided for @providerProfileUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This provider profile is unavailable.'**
  String get providerProfileUnavailable;

  /// No description provided for @account.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get account;

  /// No description provided for @personalInformation.
  ///
  /// In en, this message translates to:
  /// **'Personal information'**
  String get personalInformation;

  /// No description provided for @passwordAndLogin.
  ///
  /// In en, this message translates to:
  /// **'Password & login'**
  String get passwordAndLogin;

  /// No description provided for @twoFactorAuthentication.
  ///
  /// In en, this message translates to:
  /// **'Two-factor authentication'**
  String get twoFactorAuthentication;

  /// No description provided for @connectedAccounts.
  ///
  /// In en, this message translates to:
  /// **'Connected accounts'**
  String get connectedAccounts;

  /// No description provided for @activeSessions.
  ///
  /// In en, this message translates to:
  /// **'Active sessions'**
  String get activeSessions;

  /// No description provided for @trustedDevices.
  ///
  /// In en, this message translates to:
  /// **'Trusted devices'**
  String get trustedDevices;

  /// No description provided for @securityActivity.
  ///
  /// In en, this message translates to:
  /// **'Security activity'**
  String get securityActivity;

  /// No description provided for @preferencesAndNotifications.
  ///
  /// In en, this message translates to:
  /// **'Preferences & notifications'**
  String get preferencesAndNotifications;

  /// No description provided for @privacyAndData.
  ///
  /// In en, this message translates to:
  /// **'Privacy & data'**
  String get privacyAndData;

  /// No description provided for @accountStatus.
  ///
  /// In en, this message translates to:
  /// **'Account status'**
  String get accountStatus;

  /// No description provided for @organizationAndAccess.
  ///
  /// In en, this message translates to:
  /// **'Organization & access'**
  String get organizationAndAccess;

  /// No description provided for @languageAndRegion.
  ///
  /// In en, this message translates to:
  /// **'Language & region'**
  String get languageAndRegion;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @english.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get english;

  /// No description provided for @kiswahili.
  ///
  /// In en, this message translates to:
  /// **'Kiswahili'**
  String get kiswahili;

  /// No description provided for @categoryWifiInstallation.
  ///
  /// In en, this message translates to:
  /// **'Wi-Fi Installation & Configuration'**
  String get categoryWifiInstallation;

  /// No description provided for @categoryInternetInstallation.
  ///
  /// In en, this message translates to:
  /// **'Internet Installation & Connectivity'**
  String get categoryInternetInstallation;

  /// No description provided for @categorySolarInstallation.
  ///
  /// In en, this message translates to:
  /// **'Solar Installation & Maintenance'**
  String get categorySolarInstallation;

  /// No description provided for @categoryPaintingDecoration.
  ///
  /// In en, this message translates to:
  /// **'Painting & Decoration'**
  String get categoryPaintingDecoration;

  /// No description provided for @movingJobs.
  ///
  /// In en, this message translates to:
  /// **'Moving jobs'**
  String get movingJobs;

  /// No description provided for @providerMovingJobs.
  ///
  /// In en, this message translates to:
  /// **'Assigned moving jobs'**
  String get providerMovingJobs;

  /// No description provided for @movingJobDetails.
  ///
  /// In en, this message translates to:
  /// **'Moving job details'**
  String get movingJobDetails;

  /// No description provided for @movingStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get movingStatus;

  /// No description provided for @movingOrigin.
  ///
  /// In en, this message translates to:
  /// **'Origin'**
  String get movingOrigin;

  /// No description provided for @movingDestination.
  ///
  /// In en, this message translates to:
  /// **'Destination'**
  String get movingDestination;

  /// No description provided for @movingSchedule.
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get movingSchedule;

  /// No description provided for @movingChecklist.
  ///
  /// In en, this message translates to:
  /// **'Preparation checklist'**
  String get movingChecklist;

  /// No description provided for @movingProgress.
  ///
  /// In en, this message translates to:
  /// **'Progress'**
  String get movingProgress;

  /// No description provided for @movingAcceptedQuotation.
  ///
  /// In en, this message translates to:
  /// **'Accepted quotation'**
  String get movingAcceptedQuotation;

  /// No description provided for @movingAssessments.
  ///
  /// In en, this message translates to:
  /// **'Assessments'**
  String get movingAssessments;

  /// No description provided for @movingAmendments.
  ///
  /// In en, this message translates to:
  /// **'Amendments'**
  String get movingAmendments;

  /// No description provided for @movingConfirmCompletion.
  ///
  /// In en, this message translates to:
  /// **'Confirm completion'**
  String get movingConfirmCompletion;

  /// No description provided for @movingReportIncomplete.
  ///
  /// In en, this message translates to:
  /// **'Report incomplete work'**
  String get movingReportIncomplete;

  /// No description provided for @movingCancelJob.
  ///
  /// In en, this message translates to:
  /// **'Cancel job'**
  String get movingCancelJob;

  /// No description provided for @movingNoJobs.
  ///
  /// In en, this message translates to:
  /// **'No moving jobs yet'**
  String get movingNoJobs;

  /// No description provided for @movingRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get movingRetry;

  /// No description provided for @garbageJobs.
  ///
  /// In en, this message translates to:
  /// **'Garbage collections'**
  String get garbageJobs;

  /// No description provided for @providerGarbageJobs.
  ///
  /// In en, this message translates to:
  /// **'Assigned collections'**
  String get providerGarbageJobs;

  /// No description provided for @garbageJobDetails.
  ///
  /// In en, this message translates to:
  /// **'Collection details'**
  String get garbageJobDetails;

  /// No description provided for @garbageSchedule.
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get garbageSchedule;

  /// No description provided for @garbageChecklist.
  ///
  /// In en, this message translates to:
  /// **'Collection checklist'**
  String get garbageChecklist;

  /// No description provided for @garbageAgreements.
  ///
  /// In en, this message translates to:
  /// **'Recurring plans'**
  String get garbageAgreements;

  /// No description provided for @providerGarbageAgreements.
  ///
  /// In en, this message translates to:
  /// **'Recurring agreements'**
  String get providerGarbageAgreements;

  /// No description provided for @garbageConfirmCompletion.
  ///
  /// In en, this message translates to:
  /// **'Confirm collection'**
  String get garbageConfirmCompletion;

  /// No description provided for @garbageReportIssue.
  ///
  /// In en, this message translates to:
  /// **'Report an issue'**
  String get garbageReportIssue;

  /// No description provided for @garbageCancelJob.
  ///
  /// In en, this message translates to:
  /// **'Cancel collection'**
  String get garbageCancelJob;

  /// No description provided for @garbageNoJobs.
  ///
  /// In en, this message translates to:
  /// **'No collections yet'**
  String get garbageNoJobs;

  /// No description provided for @garbageNoAgreements.
  ///
  /// In en, this message translates to:
  /// **'No recurring plans yet'**
  String get garbageNoAgreements;

  /// No description provided for @garbageRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get garbageRetry;

  /// No description provided for @garbageAccept.
  ///
  /// In en, this message translates to:
  /// **'Accept'**
  String get garbageAccept;

  /// No description provided for @garbageDecline.
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get garbageDecline;

  /// No description provided for @garbageStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get garbageStatus;

  /// No description provided for @laundryOrders.
  ///
  /// In en, this message translates to:
  /// **'Laundry orders'**
  String get laundryOrders;

  /// No description provided for @providerLaundryOrders.
  ///
  /// In en, this message translates to:
  /// **'Assigned laundry orders'**
  String get providerLaundryOrders;

  /// No description provided for @laundryOrderDetails.
  ///
  /// In en, this message translates to:
  /// **'Laundry order details'**
  String get laundryOrderDetails;

  /// No description provided for @laundryNoOrders.
  ///
  /// In en, this message translates to:
  /// **'No laundry orders yet'**
  String get laundryNoOrders;

  /// No description provided for @laundryRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get laundryRetry;

  /// No description provided for @laundryStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get laundryStatus;

  /// No description provided for @laundrySchedule.
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get laundrySchedule;

  /// No description provided for @laundryItems.
  ///
  /// In en, this message translates to:
  /// **'Items'**
  String get laundryItems;

  /// No description provided for @laundryConfirmDelivery.
  ///
  /// In en, this message translates to:
  /// **'Confirm delivery'**
  String get laundryConfirmDelivery;

  /// No description provided for @schedulingCalendar.
  ///
  /// In en, this message translates to:
  /// **'Operational calendar'**
  String get schedulingCalendar;

  /// No description provided for @schedulingAppointments.
  ///
  /// In en, this message translates to:
  /// **'My appointments'**
  String get schedulingAppointments;

  /// No description provided for @schedulingDay.
  ///
  /// In en, this message translates to:
  /// **'Day'**
  String get schedulingDay;

  /// No description provided for @schedulingWeek.
  ///
  /// In en, this message translates to:
  /// **'Week'**
  String get schedulingWeek;

  /// No description provided for @schedulingMonth.
  ///
  /// In en, this message translates to:
  /// **'Month'**
  String get schedulingMonth;

  /// No description provided for @schedulingRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get schedulingRetry;

  /// No description provided for @schedulingNoActivities.
  ///
  /// In en, this message translates to:
  /// **'No scheduled activities'**
  String get schedulingNoActivities;

  /// No description provided for @schedulingNoAppointments.
  ///
  /// In en, this message translates to:
  /// **'No appointments yet'**
  String get schedulingNoAppointments;

  /// No description provided for @domainMoving.
  ///
  /// In en, this message translates to:
  /// **'Moving'**
  String get domainMoving;

  /// No description provided for @domainGarbage.
  ///
  /// In en, this message translates to:
  /// **'Garbage'**
  String get domainGarbage;

  /// No description provided for @domainLaundry.
  ///
  /// In en, this message translates to:
  /// **'Laundry'**
  String get domainLaundry;

  /// No description provided for @domainCleaning.
  ///
  /// In en, this message translates to:
  /// **'Cleaning'**
  String get domainCleaning;

  /// No description provided for @timezone.
  ///
  /// In en, this message translates to:
  /// **'Timezone'**
  String get timezone;

  /// No description provided for @dateFormat.
  ///
  /// In en, this message translates to:
  /// **'Date format'**
  String get dateFormat;

  /// No description provided for @numberFormat.
  ///
  /// In en, this message translates to:
  /// **'Number format'**
  String get numberFormat;

  /// No description provided for @appearance.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get appearance;

  /// No description provided for @theme.
  ///
  /// In en, this message translates to:
  /// **'Theme'**
  String get theme;

  /// No description provided for @systemDefault.
  ///
  /// In en, this message translates to:
  /// **'System default'**
  String get systemDefault;

  /// No description provided for @light.
  ///
  /// In en, this message translates to:
  /// **'Light'**
  String get light;

  /// No description provided for @dark.
  ///
  /// In en, this message translates to:
  /// **'Dark'**
  String get dark;

  /// No description provided for @currency.
  ///
  /// In en, this message translates to:
  /// **'Currency'**
  String get currency;

  /// No description provided for @defaultCurrency.
  ///
  /// In en, this message translates to:
  /// **'Default currency'**
  String get defaultCurrency;

  /// No description provided for @notificationChannels.
  ///
  /// In en, this message translates to:
  /// **'Channels'**
  String get notificationChannels;

  /// No description provided for @pushNotifications.
  ///
  /// In en, this message translates to:
  /// **'Push notifications'**
  String get pushNotifications;

  /// No description provided for @pushNotificationsDescription.
  ///
  /// In en, this message translates to:
  /// **'Receive push notifications on this device'**
  String get pushNotificationsDescription;

  /// No description provided for @emailNotifications.
  ///
  /// In en, this message translates to:
  /// **'Email notifications'**
  String get emailNotifications;

  /// No description provided for @emailNotificationsDescription.
  ///
  /// In en, this message translates to:
  /// **'Receive important updates via email'**
  String get emailNotificationsDescription;

  /// No description provided for @smsNotifications.
  ///
  /// In en, this message translates to:
  /// **'SMS notifications'**
  String get smsNotifications;

  /// No description provided for @smsNotificationsDescription.
  ///
  /// In en, this message translates to:
  /// **'Receive critical alerts via SMS'**
  String get smsNotificationsDescription;

  /// No description provided for @savePreferences.
  ///
  /// In en, this message translates to:
  /// **'Save preferences'**
  String get savePreferences;

  /// No description provided for @preferencesSaved.
  ///
  /// In en, this message translates to:
  /// **'Preferences saved successfully'**
  String get preferencesSaved;

  /// No description provided for @regionalFormats.
  ///
  /// In en, this message translates to:
  /// **'Regional formats'**
  String get regionalFormats;

  /// No description provided for @accountSettings.
  ///
  /// In en, this message translates to:
  /// **'Account settings'**
  String get accountSettings;

  /// No description provided for @emailPhone.
  ///
  /// In en, this message translates to:
  /// **'Email or phone'**
  String get emailPhone;

  /// No description provided for @changePasswordManageLogin.
  ///
  /// In en, this message translates to:
  /// **'Change password, manage login methods'**
  String get changePasswordManageLogin;

  /// No description provided for @authenticatorSmsBackup.
  ///
  /// In en, this message translates to:
  /// **'Authenticator app, SMS, backup codes'**
  String get authenticatorSmsBackup;

  /// No description provided for @googleAccountLinking.
  ///
  /// In en, this message translates to:
  /// **'Google account linking'**
  String get googleAccountLinking;

  /// No description provided for @googleSignInUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Google sign-in is not available on this platform.'**
  String get googleSignInUnavailable;

  /// No description provided for @googleSignInMisconfigured.
  ///
  /// In en, this message translates to:
  /// **'Google sign-in is misconfigured. Check the app ID and signing fingerprint.'**
  String get googleSignInMisconfigured;

  /// No description provided for @googlePlayServicesUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Google Play services could not complete sign-in. Update Google Play services and try again.'**
  String get googlePlayServicesUnavailable;

  /// No description provided for @googleSignInUiUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Google sign-in could not open on this device. Close other sign-in prompts and retry.'**
  String get googleSignInUiUnavailable;

  /// No description provided for @googleIdentityTokenMissing.
  ///
  /// In en, this message translates to:
  /// **'Google did not provide an identity token. Check the mobile OAuth configuration.'**
  String get googleIdentityTokenMissing;

  /// No description provided for @googleSignInFailed.
  ///
  /// In en, this message translates to:
  /// **'Google sign-in failed. Please try again.'**
  String get googleSignInFailed;

  /// No description provided for @googleAccountLinkedSuccessfully.
  ///
  /// In en, this message translates to:
  /// **'Google account linked successfully'**
  String get googleAccountLinkedSuccessfully;

  /// No description provided for @whereSignedIn.
  ///
  /// In en, this message translates to:
  /// **'Where you’re signed in'**
  String get whereSignedIn;

  /// No description provided for @manageRegisteredDevices.
  ///
  /// In en, this message translates to:
  /// **'Manage your registered devices'**
  String get manageRegisteredDevices;

  /// No description provided for @recentSignInsSecurityEvents.
  ///
  /// In en, this message translates to:
  /// **'Recent sign-ins and security events'**
  String get recentSignInsSecurityEvents;

  /// No description provided for @dataExportAccountDeletion.
  ///
  /// In en, this message translates to:
  /// **'Data export, account deletion'**
  String get dataExportAccountDeletion;

  /// No description provided for @verificationRestrictions.
  ///
  /// In en, this message translates to:
  /// **'Verification status, restrictions'**
  String get verificationRestrictions;

  /// No description provided for @organizationMemberships.
  ///
  /// In en, this message translates to:
  /// **'Your organization memberships'**
  String get organizationMemberships;

  /// No description provided for @systemEmail.
  ///
  /// In en, this message translates to:
  /// **'System email'**
  String get systemEmail;

  /// No description provided for @kenyaEnglish.
  ///
  /// In en, this message translates to:
  /// **'English (Kenya) - 1,234.56'**
  String get kenyaEnglish;

  /// No description provided for @ukEnglish.
  ///
  /// In en, this message translates to:
  /// **'English (UK) - 1,234.56'**
  String get ukEnglish;

  /// No description provided for @kenyaSwahili.
  ///
  /// In en, this message translates to:
  /// **'Kiswahili (Kenya) - 1,234.56'**
  String get kenyaSwahili;

  /// No description provided for @dateDayFirst.
  ///
  /// In en, this message translates to:
  /// **'DD/MM/YYYY (31/12/2024)'**
  String get dateDayFirst;

  /// No description provided for @dateMonthFirst.
  ///
  /// In en, this message translates to:
  /// **'MM/DD/YYYY (12/31/2024)'**
  String get dateMonthFirst;

  /// No description provided for @dateIso.
  ///
  /// In en, this message translates to:
  /// **'YYYY-MM-DD (2024-12-31)'**
  String get dateIso;

  /// No description provided for @nairobiTimezone.
  ///
  /// In en, this message translates to:
  /// **'Nairobi (EAT) UTC+3'**
  String get nairobiTimezone;

  /// No description provided for @kampalaTimezone.
  ///
  /// In en, this message translates to:
  /// **'Kampala (EAT) UTC+3'**
  String get kampalaTimezone;

  /// No description provided for @darEsSalaamTimezone.
  ///
  /// In en, this message translates to:
  /// **'Dar es Salaam (EAT) UTC+3'**
  String get darEsSalaamTimezone;

  /// No description provided for @utcTimezone.
  ///
  /// In en, this message translates to:
  /// **'UTC (Coordinated Universal Time)'**
  String get utcTimezone;

  /// No description provided for @currencyKes.
  ///
  /// In en, this message translates to:
  /// **'KES - Kenyan Shilling'**
  String get currencyKes;

  /// No description provided for @currencyUsd.
  ///
  /// In en, this message translates to:
  /// **'USD - US Dollar'**
  String get currencyUsd;

  /// No description provided for @currencyEur.
  ///
  /// In en, this message translates to:
  /// **'EUR - Euro'**
  String get currencyEur;

  /// No description provided for @currencyGbp.
  ///
  /// In en, this message translates to:
  /// **'GBP - British Pound'**
  String get currencyGbp;

  /// No description provided for @home.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get home;

  /// No description provided for @explore.
  ///
  /// In en, this message translates to:
  /// **'Explore'**
  String get explore;

  /// No description provided for @visits.
  ///
  /// In en, this message translates to:
  /// **'Visits'**
  String get visits;

  /// No description provided for @profile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get profile;

  /// No description provided for @whatDoYouNeed.
  ///
  /// In en, this message translates to:
  /// **'What do you need?'**
  String get whatDoYouNeed;

  /// No description provided for @findAvailableHomes.
  ///
  /// In en, this message translates to:
  /// **'Find available homes'**
  String get findAvailableHomes;

  /// No description provided for @discoverSearchSaveHomes.
  ///
  /// In en, this message translates to:
  /// **'Discover, search and save rental homes'**
  String get discoverSearchSaveHomes;

  /// No description provided for @siteVisitSafety.
  ///
  /// In en, this message translates to:
  /// **'Site visit safety'**
  String get siteVisitSafety;

  /// No description provided for @manageTemporaryLocationSharing.
  ///
  /// In en, this message translates to:
  /// **'Manage temporary location sharing'**
  String get manageTemporaryLocationSharing;

  /// No description provided for @forLandlords.
  ///
  /// In en, this message translates to:
  /// **'For landlords'**
  String get forLandlords;

  /// No description provided for @manageYourProperties.
  ///
  /// In en, this message translates to:
  /// **'Manage your properties'**
  String get manageYourProperties;

  /// No description provided for @forProviders.
  ///
  /// In en, this message translates to:
  /// **'For providers'**
  String get forProviders;

  /// No description provided for @providerOnboardingAndSetup.
  ///
  /// In en, this message translates to:
  /// **'Provider onboarding & setup'**
  String get providerOnboardingAndSetup;

  /// No description provided for @openProviderDashboard.
  ///
  /// In en, this message translates to:
  /// **'Open provider dashboard'**
  String get openProviderDashboard;

  /// No description provided for @whatAreYouLookingFor.
  ///
  /// In en, this message translates to:
  /// **'What are you looking for?'**
  String get whatAreYouLookingFor;

  /// No description provided for @exploreHomesAndListings.
  ///
  /// In en, this message translates to:
  /// **'Explore homes and listings'**
  String get exploreHomesAndListings;

  /// No description provided for @allListings.
  ///
  /// In en, this message translates to:
  /// **'All listings'**
  String get allListings;

  /// No description provided for @homesForRent.
  ///
  /// In en, this message translates to:
  /// **'Homes for rent'**
  String get homesForRent;

  /// No description provided for @homesForSale.
  ///
  /// In en, this message translates to:
  /// **'Homes for sale'**
  String get homesForSale;

  /// No description provided for @studentHousing.
  ///
  /// In en, this message translates to:
  /// **'Student housing'**
  String get studentHousing;

  /// No description provided for @shortStays.
  ///
  /// In en, this message translates to:
  /// **'Short stays'**
  String get shortStays;

  /// No description provided for @commercialSpaces.
  ///
  /// In en, this message translates to:
  /// **'Commercial spaces'**
  String get commercialSpaces;

  /// No description provided for @landForSale.
  ///
  /// In en, this message translates to:
  /// **'Land'**
  String get landForSale;

  /// No description provided for @servicesNearYou.
  ///
  /// In en, this message translates to:
  /// **'Services near you'**
  String get servicesNearYou;

  /// No description provided for @browseAllServices.
  ///
  /// In en, this message translates to:
  /// **'Browse all service providers'**
  String get browseAllServices;

  /// No description provided for @serviceCategoryDescription.
  ///
  /// In en, this message translates to:
  /// **'Choose a service to find providers and request help.'**
  String get serviceCategoryDescription;

  /// No description provided for @properties.
  ///
  /// In en, this message translates to:
  /// **'Properties'**
  String get properties;

  /// No description provided for @laundries.
  ///
  /// In en, this message translates to:
  /// **'Laundries'**
  String get laundries;

  /// No description provided for @movers.
  ///
  /// In en, this message translates to:
  /// **'Movers'**
  String get movers;

  /// No description provided for @garbage.
  ///
  /// In en, this message translates to:
  /// **'Garbage'**
  String get garbage;

  /// No description provided for @featuredHomes.
  ///
  /// In en, this message translates to:
  /// **'Featured homes'**
  String get featuredHomes;

  /// No description provided for @seeAll.
  ///
  /// In en, this message translates to:
  /// **'See all'**
  String get seeAll;

  /// No description provided for @findYourNextHome.
  ///
  /// In en, this message translates to:
  /// **'Find your next home'**
  String get findYourNextHome;

  /// No description provided for @homeHeroDescription.
  ///
  /// In en, this message translates to:
  /// **'Explore available homes and trusted local services across Kenya.'**
  String get homeHeroDescription;

  /// No description provided for @searchSuburbEstatePrice.
  ///
  /// In en, this message translates to:
  /// **'Search suburb, estate or price'**
  String get searchSuburbEstatePrice;

  /// No description provided for @verified.
  ///
  /// In en, this message translates to:
  /// **'Verified'**
  String get verified;

  /// No description provided for @perMonth.
  ///
  /// In en, this message translates to:
  /// **'/month'**
  String get perMonth;

  /// No description provided for @viewProfile.
  ///
  /// In en, this message translates to:
  /// **'View profile'**
  String get viewProfile;

  /// No description provided for @settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get settings;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @getKejaMember.
  ///
  /// In en, this message translates to:
  /// **'GetKeja member'**
  String get getKejaMember;

  /// No description provided for @specializedProfiles.
  ///
  /// In en, this message translates to:
  /// **'Specialized profiles'**
  String get specializedProfiles;

  /// No description provided for @specializedProfilesDescription.
  ///
  /// In en, this message translates to:
  /// **'Create and manage your seeker, provider, or business profiles'**
  String get specializedProfilesDescription;

  /// No description provided for @editProfile.
  ///
  /// In en, this message translates to:
  /// **'Edit profile'**
  String get editProfile;

  /// No description provided for @editProfileDescription.
  ///
  /// In en, this message translates to:
  /// **'Update your name, phone, and other details'**
  String get editProfileDescription;

  /// No description provided for @changePassword.
  ///
  /// In en, this message translates to:
  /// **'Change password'**
  String get changePassword;

  /// No description provided for @updatePassword.
  ///
  /// In en, this message translates to:
  /// **'Update your password'**
  String get updatePassword;

  /// No description provided for @manageConnectedAccounts.
  ///
  /// In en, this message translates to:
  /// **'Manage Google and other linked accounts'**
  String get manageConnectedAccounts;

  /// No description provided for @security.
  ///
  /// In en, this message translates to:
  /// **'Security'**
  String get security;

  /// No description provided for @mfaMethods.
  ///
  /// In en, this message translates to:
  /// **'MFA methods'**
  String get mfaMethods;

  /// No description provided for @mfaRecoveryCodeTitle.
  ///
  /// In en, this message translates to:
  /// **'Recovery code'**
  String get mfaRecoveryCodeTitle;

  /// No description provided for @mfaRecoveryInstructions.
  ///
  /// In en, this message translates to:
  /// **'Enter one unused recovery code. Each code works once.'**
  String get mfaRecoveryInstructions;

  /// No description provided for @mfaSaveRecoveryCodes.
  ///
  /// In en, this message translates to:
  /// **'Save your recovery codes'**
  String get mfaSaveRecoveryCodes;

  /// No description provided for @mfaRecoveryCodesSecureWarning.
  ///
  /// In en, this message translates to:
  /// **'Each code works once. Store them somewhere private and secure. Anyone with these codes can access your account.'**
  String get mfaRecoveryCodesSecureWarning;

  /// No description provided for @mfaRecoveryCodesSavedConfirmation.
  ///
  /// In en, this message translates to:
  /// **'I saved these codes securely'**
  String get mfaRecoveryCodesSavedConfirmation;

  /// No description provided for @mfaRegenerateRecoveryCodesTitle.
  ///
  /// In en, this message translates to:
  /// **'Regenerate recovery codes?'**
  String get mfaRegenerateRecoveryCodesTitle;

  /// No description provided for @mfaRegenerateRecoveryCodesWarning.
  ///
  /// In en, this message translates to:
  /// **'This replaces every existing recovery code. Save the new codes securely; each can be used once.'**
  String get mfaRegenerateRecoveryCodesWarning;

  /// No description provided for @mfaEnterUnusedRecoveryCode.
  ///
  /// In en, this message translates to:
  /// **'Enter an unused recovery code'**
  String get mfaEnterUnusedRecoveryCode;

  /// No description provided for @mfaLegacyRecoveryCodesWarning.
  ///
  /// In en, this message translates to:
  /// **'Some unused codes use a legacy hash and have not been upgraded. To renew them safely, choose Regenerate and confirm one unused code. The existing set remains valid until the replacement succeeds.'**
  String get mfaLegacyRecoveryCodesWarning;

  /// No description provided for @manageMfaMethods.
  ///
  /// In en, this message translates to:
  /// **'Manage authenticator apps and recovery codes'**
  String get manageMfaMethods;

  /// No description provided for @devices.
  ///
  /// In en, this message translates to:
  /// **'Devices'**
  String get devices;

  /// No description provided for @manageDevices.
  ///
  /// In en, this message translates to:
  /// **'View and manage your trusted devices'**
  String get manageDevices;

  /// No description provided for @reviewSessions.
  ///
  /// In en, this message translates to:
  /// **'Review and revoke active sign-ins'**
  String get reviewSessions;

  /// No description provided for @email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @phone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get phone;

  /// No description provided for @mfa.
  ///
  /// In en, this message translates to:
  /// **'MFA'**
  String get mfa;

  /// No description provided for @enabled.
  ///
  /// In en, this message translates to:
  /// **'Enabled'**
  String get enabled;

  /// No description provided for @disabled.
  ///
  /// In en, this message translates to:
  /// **'Disabled'**
  String get disabled;

  /// No description provided for @unverified.
  ///
  /// In en, this message translates to:
  /// **'Unverified'**
  String get unverified;

  /// No description provided for @unknown.
  ///
  /// In en, this message translates to:
  /// **'Unknown'**
  String get unknown;

  /// No description provided for @aboutThisHome.
  ///
  /// In en, this message translates to:
  /// **'About This Home'**
  String get aboutThisHome;

  /// No description provided for @accountReference.
  ///
  /// In en, this message translates to:
  /// **'Account reference'**
  String get accountReference;

  /// No description provided for @active.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get active;

  /// No description provided for @activeFilters.
  ///
  /// In en, this message translates to:
  /// **'Active Filters'**
  String get activeFilters;

  /// No description provided for @alertDaily.
  ///
  /// In en, this message translates to:
  /// **'Alert Daily'**
  String get alertDaily;

  /// No description provided for @alertFrequency.
  ///
  /// In en, this message translates to:
  /// **'Alert Frequency'**
  String get alertFrequency;

  /// No description provided for @alertImmediately.
  ///
  /// In en, this message translates to:
  /// **'Alert Immediately'**
  String get alertImmediately;

  /// No description provided for @alertsOff.
  ///
  /// In en, this message translates to:
  /// **'Alerts off'**
  String get alertsOff;

  /// No description provided for @alertsOn.
  ///
  /// In en, this message translates to:
  /// **'Alerts on'**
  String get alertsOn;

  /// No description provided for @alertWeekly.
  ///
  /// In en, this message translates to:
  /// **'Alert Weekly'**
  String get alertWeekly;

  /// No description provided for @amenities.
  ///
  /// In en, this message translates to:
  /// **'Amenities'**
  String get amenities;

  /// No description provided for @amenitiesAndFeatures.
  ///
  /// In en, this message translates to:
  /// **'Amenities And Features'**
  String get amenitiesAndFeatures;

  /// No description provided for @amountLabel.
  ///
  /// In en, this message translates to:
  /// **'Amount Label'**
  String get amountLabel;

  /// No description provided for @amountOutstanding.
  ///
  /// In en, this message translates to:
  /// **'Amount Outstanding'**
  String get amountOutstanding;

  /// No description provided for @amountPaid.
  ///
  /// In en, this message translates to:
  /// **'Amount Paid'**
  String get amountPaid;

  /// No description provided for @any.
  ///
  /// In en, this message translates to:
  /// **'Any'**
  String get any;

  /// No description provided for @applyFiltersSaveSearch.
  ///
  /// In en, this message translates to:
  /// **'Apply Filters Save Search'**
  String get applyFiltersSaveSearch;

  /// No description provided for @applyNow.
  ///
  /// In en, this message translates to:
  /// **'Apply Now'**
  String get applyNow;

  /// No description provided for @availableFrom.
  ///
  /// In en, this message translates to:
  /// **'Available From'**
  String get availableFrom;

  /// No description provided for @bedrooms.
  ///
  /// In en, this message translates to:
  /// **'Bedrooms'**
  String get bedrooms;

  /// No description provided for @businessNumber.
  ///
  /// In en, this message translates to:
  /// **'Business Number'**
  String get businessNumber;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @categoryApartments.
  ///
  /// In en, this message translates to:
  /// **'Category Apartments'**
  String get categoryApartments;

  /// No description provided for @categoryBedsitters.
  ///
  /// In en, this message translates to:
  /// **'Category Bedsitters'**
  String get categoryBedsitters;

  /// No description provided for @categoryCommercial.
  ///
  /// In en, this message translates to:
  /// **'Category Commercial'**
  String get categoryCommercial;

  /// No description provided for @categoryHouses.
  ///
  /// In en, this message translates to:
  /// **'Category Houses'**
  String get categoryHouses;

  /// No description provided for @categoryLand.
  ///
  /// In en, this message translates to:
  /// **'Category Land'**
  String get categoryLand;

  /// No description provided for @categoryStudios.
  ///
  /// In en, this message translates to:
  /// **'Category Studios'**
  String get categoryStudios;

  /// No description provided for @categoryTownhouses.
  ///
  /// In en, this message translates to:
  /// **'Category Townhouses'**
  String get categoryTownhouses;

  /// No description provided for @checkingStatus.
  ///
  /// In en, this message translates to:
  /// **'Checking Status'**
  String get checkingStatus;

  /// No description provided for @checkoutFailed.
  ///
  /// In en, this message translates to:
  /// **'Checkout Failed'**
  String get checkoutFailed;

  /// No description provided for @checkoutUrl.
  ///
  /// In en, this message translates to:
  /// **'Checkout Url'**
  String get checkoutUrl;

  /// No description provided for @checkStatus.
  ///
  /// In en, this message translates to:
  /// **'Check Status'**
  String get checkStatus;

  /// No description provided for @chooseDifferentMethod.
  ///
  /// In en, this message translates to:
  /// **'Choose Different Method'**
  String get chooseDifferentMethod;

  /// No description provided for @clearFilters.
  ///
  /// In en, this message translates to:
  /// **'Clear Filters'**
  String get clearFilters;

  /// No description provided for @closeGallery.
  ///
  /// In en, this message translates to:
  /// **'Close Gallery'**
  String get closeGallery;

  /// No description provided for @compareAdded.
  ///
  /// In en, this message translates to:
  /// **'Compare Added'**
  String get compareAdded;

  /// No description provided for @compareAllowed.
  ///
  /// In en, this message translates to:
  /// **'Compare Allowed'**
  String get compareAllowed;

  /// No description provided for @compareAlreadyAdded.
  ///
  /// In en, this message translates to:
  /// **'Compare Already Added'**
  String get compareAlreadyAdded;

  /// No description provided for @compareAmenities.
  ///
  /// In en, this message translates to:
  /// **'Amenities'**
  String get compareAmenities;

  /// No description provided for @compareAtMax.
  ///
  /// In en, this message translates to:
  /// **'Comparison list is full. Remove a property to add another.'**
  String get compareAtMax;

  /// No description provided for @compareAvailableFrom.
  ///
  /// In en, this message translates to:
  /// **'Compare Available From'**
  String get compareAvailableFrom;

  /// No description provided for @compareBathrooms.
  ///
  /// In en, this message translates to:
  /// **'Bathrooms'**
  String get compareBathrooms;

  /// No description provided for @compareBaths.
  ///
  /// In en, this message translates to:
  /// **'Bathrooms'**
  String get compareBaths;

  /// No description provided for @compareBedrooms.
  ///
  /// In en, this message translates to:
  /// **'Bedrooms'**
  String get compareBedrooms;

  /// No description provided for @compareBeds.
  ///
  /// In en, this message translates to:
  /// **'beds'**
  String get compareBeds;

  /// No description provided for @compareClear.
  ///
  /// In en, this message translates to:
  /// **'Clear all'**
  String get compareClear;

  /// No description provided for @compareClearConfirm.
  ///
  /// In en, this message translates to:
  /// **'Are you sure you want to clear all compared properties?'**
  String get compareClearConfirm;

  /// No description provided for @compareCounty.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get compareCounty;

  /// No description provided for @compareDeposit.
  ///
  /// In en, this message translates to:
  /// **'Compare Deposit'**
  String get compareDeposit;

  /// No description provided for @compareDifferencesOnly.
  ///
  /// In en, this message translates to:
  /// **'Compare Differences Only'**
  String get compareDifferencesOnly;

  /// No description provided for @compareEmptyDescription.
  ///
  /// In en, this message translates to:
  /// **'Tap the compare icon on any listing to add it here. You can compare up to 4 properties side by side.'**
  String get compareEmptyDescription;

  /// No description provided for @compareEmptyTitle.
  ///
  /// In en, this message translates to:
  /// **'No properties compared yet'**
  String get compareEmptyTitle;

  /// No description provided for @compareFurnished.
  ///
  /// In en, this message translates to:
  /// **'Compare Furnished'**
  String get compareFurnished;

  /// No description provided for @compareFurnishing.
  ///
  /// In en, this message translates to:
  /// **'Compare Furnishing'**
  String get compareFurnishing;

  /// No description provided for @compareLocation.
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get compareLocation;

  /// No description provided for @compareNo.
  ///
  /// In en, this message translates to:
  /// **'Compare No'**
  String get compareNo;

  /// No description provided for @compareNotAllowed.
  ///
  /// In en, this message translates to:
  /// **'Compare Not Allowed'**
  String get compareNotAllowed;

  /// No description provided for @compareNotDisclosed.
  ///
  /// In en, this message translates to:
  /// **'Compare Not Disclosed'**
  String get compareNotDisclosed;

  /// No description provided for @compareOverview.
  ///
  /// In en, this message translates to:
  /// **'Compare Overview'**
  String get compareOverview;

  /// No description provided for @comparePetPolicy.
  ///
  /// In en, this message translates to:
  /// **'Compare Pet Policy'**
  String get comparePetPolicy;

  /// No description provided for @comparePrice.
  ///
  /// In en, this message translates to:
  /// **'Price'**
  String get comparePrice;

  /// No description provided for @comparePriceOnRequest.
  ///
  /// In en, this message translates to:
  /// **'Compare Price On Request'**
  String get comparePriceOnRequest;

  /// No description provided for @comparePricing.
  ///
  /// In en, this message translates to:
  /// **'Pricing'**
  String get comparePricing;

  /// No description provided for @compareSmoking.
  ///
  /// In en, this message translates to:
  /// **'Compare Smoking'**
  String get compareSmoking;

  /// No description provided for @compareSpecifications.
  ///
  /// In en, this message translates to:
  /// **'Compare Specifications'**
  String get compareSpecifications;

  /// No description provided for @compareTitle.
  ///
  /// In en, this message translates to:
  /// **'Compare Title'**
  String get compareTitle;

  /// No description provided for @compareTown.
  ///
  /// In en, this message translates to:
  /// **'Town'**
  String get compareTown;

  /// No description provided for @compareUnfurnished.
  ///
  /// In en, this message translates to:
  /// **'Compare Unfurnished'**
  String get compareUnfurnished;

  /// No description provided for @compareViewDetails.
  ///
  /// In en, this message translates to:
  /// **'Compare View Details'**
  String get compareViewDetails;

  /// No description provided for @compareYes.
  ///
  /// In en, this message translates to:
  /// **'Compare Yes'**
  String get compareYes;

  /// No description provided for @completePaymentInBrowser.
  ///
  /// In en, this message translates to:
  /// **'Complete Payment In Browser'**
  String get completePaymentInBrowser;

  /// No description provided for @configured.
  ///
  /// In en, this message translates to:
  /// **'Configured'**
  String get configured;

  /// No description provided for @couldNotDeleteSearch.
  ///
  /// In en, this message translates to:
  /// **'Could Not Delete Search'**
  String get couldNotDeleteSearch;

  /// No description provided for @couldNotLoadNotifications.
  ///
  /// In en, this message translates to:
  /// **'Could Not Load Notifications'**
  String get couldNotLoadNotifications;

  /// No description provided for @couldNotLoadProperty.
  ///
  /// In en, this message translates to:
  /// **'Could Not Load Property'**
  String get couldNotLoadProperty;

  /// No description provided for @couldNotLoadSavedHomes.
  ///
  /// In en, this message translates to:
  /// **'Could Not Load Saved Homes'**
  String get couldNotLoadSavedHomes;

  /// No description provided for @couldNotLoadSavedSearches.
  ///
  /// In en, this message translates to:
  /// **'Could Not Load Saved Searches'**
  String get couldNotLoadSavedSearches;

  /// No description provided for @couldNotRunSearch.
  ///
  /// In en, this message translates to:
  /// **'Could not run the search. Please try again.'**
  String get couldNotRunSearch;

  /// No description provided for @couldNotUpdateAlerts.
  ///
  /// In en, this message translates to:
  /// **'Could Not Update Alerts'**
  String get couldNotUpdateAlerts;

  /// No description provided for @couldNotUpdateSearch.
  ///
  /// In en, this message translates to:
  /// **'Could Not Update Search'**
  String get couldNotUpdateSearch;

  /// No description provided for @county.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get county;

  /// No description provided for @deleteSavedSearch.
  ///
  /// In en, this message translates to:
  /// **'Delete Saved Search'**
  String get deleteSavedSearch;

  /// No description provided for @deleteSearch.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get deleteSearch;

  /// No description provided for @deposit.
  ///
  /// In en, this message translates to:
  /// **'Deposit'**
  String get deposit;

  /// No description provided for @depositBalance.
  ///
  /// In en, this message translates to:
  /// **'Deposit Balance'**
  String get depositBalance;

  /// No description provided for @deposits.
  ///
  /// In en, this message translates to:
  /// **'Deposits'**
  String get deposits;

  /// No description provided for @depositExpectedAmount.
  ///
  /// In en, this message translates to:
  /// **'Contractual amount'**
  String get depositExpectedAmount;

  /// No description provided for @depositReceivedAmount.
  ///
  /// In en, this message translates to:
  /// **'Confirmed received'**
  String get depositReceivedAmount;

  /// No description provided for @depositHeldBalance.
  ///
  /// In en, this message translates to:
  /// **'Recorded balance'**
  String get depositHeldBalance;

  /// No description provided for @depositViewDetails.
  ///
  /// In en, this message translates to:
  /// **'View details'**
  String get depositViewDetails;

  /// No description provided for @depositManagerTitle.
  ///
  /// In en, this message translates to:
  /// **'Rental deposits'**
  String get depositManagerTitle;

  /// No description provided for @depositManagerSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Review deposit balances, payments and settlements'**
  String get depositManagerSubtitle;

  /// No description provided for @depositManagerFilterProperty.
  ///
  /// In en, this message translates to:
  /// **'Property ID'**
  String get depositManagerFilterProperty;

  /// No description provided for @depositManagerFilterTenancy.
  ///
  /// In en, this message translates to:
  /// **'Tenancy ID'**
  String get depositManagerFilterTenancy;

  /// No description provided for @depositManagerFilterStatus.
  ///
  /// In en, this message translates to:
  /// **'Deposit status'**
  String get depositManagerFilterStatus;

  /// No description provided for @depositManagerAllStatuses.
  ///
  /// In en, this message translates to:
  /// **'All statuses'**
  String get depositManagerAllStatuses;

  /// No description provided for @depositManagerApplyFilters.
  ///
  /// In en, this message translates to:
  /// **'Apply filters'**
  String get depositManagerApplyFilters;

  /// No description provided for @depositManagerClearFilters.
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get depositManagerClearFilters;

  /// No description provided for @depositManagerEmpty.
  ///
  /// In en, this message translates to:
  /// **'No deposits match these filters.'**
  String get depositManagerEmpty;

  /// No description provided for @depositDetailTitle.
  ///
  /// In en, this message translates to:
  /// **'Deposit details'**
  String get depositDetailTitle;

  /// No description provided for @depositPaymentsAndReceipts.
  ///
  /// In en, this message translates to:
  /// **'Payments and receipts'**
  String get depositPaymentsAndReceipts;

  /// No description provided for @depositDeductionTitle.
  ///
  /// In en, this message translates to:
  /// **'Deductions'**
  String get depositDeductionTitle;

  /// No description provided for @depositNoDeductions.
  ///
  /// In en, this message translates to:
  /// **'No deductions have been proposed.'**
  String get depositNoDeductions;

  /// No description provided for @depositDeductionReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get depositDeductionReason;

  /// No description provided for @depositDeductionDescription.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get depositDeductionDescription;

  /// No description provided for @depositEvidenceReference.
  ///
  /// In en, this message translates to:
  /// **'Evidence reference'**
  String get depositEvidenceReference;

  /// No description provided for @depositProposeDeduction.
  ///
  /// In en, this message translates to:
  /// **'Propose deduction'**
  String get depositProposeDeduction;

  /// No description provided for @depositApproveDeduction.
  ///
  /// In en, this message translates to:
  /// **'Approve deduction'**
  String get depositApproveDeduction;

  /// No description provided for @depositDisputeDeduction.
  ///
  /// In en, this message translates to:
  /// **'Dispute deduction'**
  String get depositDisputeDeduction;

  /// No description provided for @depositDisputeReason.
  ///
  /// In en, this message translates to:
  /// **'Explain why you dispute this deduction'**
  String get depositDisputeReason;

  /// No description provided for @depositEligibilityTitle.
  ///
  /// In en, this message translates to:
  /// **'Settlement eligibility'**
  String get depositEligibilityTitle;

  /// No description provided for @depositEligible.
  ///
  /// In en, this message translates to:
  /// **'Eligible for settlement'**
  String get depositEligible;

  /// No description provided for @depositNotEligible.
  ///
  /// In en, this message translates to:
  /// **'Not yet eligible'**
  String get depositNotEligible;

  /// No description provided for @depositSettlementTitle.
  ///
  /// In en, this message translates to:
  /// **'Settlements'**
  String get depositSettlementTitle;

  /// No description provided for @depositManualSettlementNotice.
  ///
  /// In en, this message translates to:
  /// **'Manual settlement: a finance reviewer must confirm submitted evidence. This is not a provider-confirmed refund.'**
  String get depositManualSettlementNotice;

  /// No description provided for @depositSettlementAmount.
  ///
  /// In en, this message translates to:
  /// **'Settlement amount'**
  String get depositSettlementAmount;

  /// No description provided for @depositStartSettlement.
  ///
  /// In en, this message translates to:
  /// **'Start settlement'**
  String get depositStartSettlement;

  /// No description provided for @depositSubmitSettlementEvidence.
  ///
  /// In en, this message translates to:
  /// **'Submit settlement evidence'**
  String get depositSubmitSettlementEvidence;

  /// No description provided for @depositSettlementEvidence.
  ///
  /// In en, this message translates to:
  /// **'Settlement evidence reference'**
  String get depositSettlementEvidence;

  /// No description provided for @depositExternalTransactionReference.
  ///
  /// In en, this message translates to:
  /// **'External transaction reference'**
  String get depositExternalTransactionReference;

  /// No description provided for @depositStatusPending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get depositStatusPending;

  /// No description provided for @depositStatusProcessing.
  ///
  /// In en, this message translates to:
  /// **'Processing'**
  String get depositStatusProcessing;

  /// No description provided for @depositStatusCompleted.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get depositStatusCompleted;

  /// No description provided for @depositStatusFailed.
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get depositStatusFailed;

  /// No description provided for @depositStatusProposed.
  ///
  /// In en, this message translates to:
  /// **'Proposed'**
  String get depositStatusProposed;

  /// No description provided for @depositStatusApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get depositStatusApproved;

  /// No description provided for @depositStatusDisputed.
  ///
  /// In en, this message translates to:
  /// **'Disputed'**
  String get depositStatusDisputed;

  /// No description provided for @depositStatusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get depositStatusRejected;

  /// No description provided for @depositStatusApplied.
  ///
  /// In en, this message translates to:
  /// **'Applied'**
  String get depositStatusApplied;

  /// No description provided for @depositReconciliationTitle.
  ///
  /// In en, this message translates to:
  /// **'Reconciliation'**
  String get depositReconciliationTitle;

  /// No description provided for @depositReconciled.
  ///
  /// In en, this message translates to:
  /// **'Deposit balances and liability journal reconcile.'**
  String get depositReconciled;

  /// No description provided for @depositReconciliationNeedsReview.
  ///
  /// In en, this message translates to:
  /// **'The deposit does not reconcile. Contact finance support.'**
  String get depositReconciliationNeedsReview;

  /// No description provided for @depositActionSuccess.
  ///
  /// In en, this message translates to:
  /// **'Deposit update confirmed.'**
  String get depositActionSuccess;

  /// No description provided for @depositActionError.
  ///
  /// In en, this message translates to:
  /// **'The deposit action could not be completed: {error}'**
  String depositActionError(Object error);

  /// No description provided for @depositNoPayments.
  ///
  /// In en, this message translates to:
  /// **'No deposit payments have been recorded.'**
  String get depositNoPayments;

  /// No description provided for @depositTransactionHistory.
  ///
  /// In en, this message translates to:
  /// **'Deposit ledger history'**
  String get depositTransactionHistory;

  /// No description provided for @depositAuditHistory.
  ///
  /// In en, this message translates to:
  /// **'Deposit activity history'**
  String get depositAuditHistory;

  /// No description provided for @depositEventEligibilityChecked.
  ///
  /// In en, this message translates to:
  /// **'Settlement eligibility checked'**
  String get depositEventEligibilityChecked;

  /// No description provided for @depositEventDeductionProposed.
  ///
  /// In en, this message translates to:
  /// **'Deduction proposed'**
  String get depositEventDeductionProposed;

  /// No description provided for @depositEventDeductionApproved.
  ///
  /// In en, this message translates to:
  /// **'Tenant approved deduction'**
  String get depositEventDeductionApproved;

  /// No description provided for @depositEventDeductionDisputed.
  ///
  /// In en, this message translates to:
  /// **'Tenant disputed deduction'**
  String get depositEventDeductionDisputed;

  /// No description provided for @depositEventDeductionFinanceApproved.
  ///
  /// In en, this message translates to:
  /// **'Finance approved deduction'**
  String get depositEventDeductionFinanceApproved;

  /// No description provided for @depositEventDeductionFinanceRejected.
  ///
  /// In en, this message translates to:
  /// **'Finance rejected deduction'**
  String get depositEventDeductionFinanceRejected;

  /// No description provided for @depositEventSettlementRequested.
  ///
  /// In en, this message translates to:
  /// **'Manual settlement requested'**
  String get depositEventSettlementRequested;

  /// No description provided for @depositEventSettlementEvidenceSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Settlement evidence submitted'**
  String get depositEventSettlementEvidenceSubmitted;

  /// No description provided for @depositEventSettlementConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Manual settlement confirmed'**
  String get depositEventSettlementConfirmed;

  /// No description provided for @depositEventSettlementFailed.
  ///
  /// In en, this message translates to:
  /// **'Manual settlement failed'**
  String get depositEventSettlementFailed;

  /// No description provided for @depositStatusPartiallyRefunded.
  ///
  /// In en, this message translates to:
  /// **'Partially settled'**
  String get depositStatusPartiallyRefunded;

  /// No description provided for @depositStatusForfeited.
  ///
  /// In en, this message translates to:
  /// **'Forfeited'**
  String get depositStatusForfeited;

  /// No description provided for @depositStatusTransferred.
  ///
  /// In en, this message translates to:
  /// **'Transferred'**
  String get depositStatusTransferred;

  /// No description provided for @depositTransactionForfeited.
  ///
  /// In en, this message translates to:
  /// **'Forfeited'**
  String get depositTransactionForfeited;

  /// No description provided for @depositStatusUnknown.
  ///
  /// In en, this message translates to:
  /// **'Unknown'**
  String get depositStatusUnknown;

  /// No description provided for @depositTransactionTransferred.
  ///
  /// In en, this message translates to:
  /// **'Transferred'**
  String get depositTransactionTransferred;

  /// No description provided for @depositTransactionAdjusted.
  ///
  /// In en, this message translates to:
  /// **'Adjusted'**
  String get depositTransactionAdjusted;

  /// No description provided for @depositInvalidAmount.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid amount within the recorded balance.'**
  String get depositInvalidAmount;

  /// No description provided for @depositRequiredField.
  ///
  /// In en, this message translates to:
  /// **'This field is required.'**
  String get depositRequiredField;

  /// No description provided for @depositOutstandingAmount.
  ///
  /// In en, this message translates to:
  /// **'Remaining amount'**
  String get depositOutstandingAmount;

  /// No description provided for @depositNoDeposits.
  ///
  /// In en, this message translates to:
  /// **'No deposit obligations'**
  String get depositNoDeposits;

  /// No description provided for @depositHistory.
  ///
  /// In en, this message translates to:
  /// **'Deposit transaction history'**
  String get depositHistory;

  /// No description provided for @depositFullyPaid.
  ///
  /// In en, this message translates to:
  /// **'Deposit obligation fully paid'**
  String get depositFullyPaid;

  /// No description provided for @depositPay.
  ///
  /// In en, this message translates to:
  /// **'Pay deposit balance'**
  String get depositPay;

  /// No description provided for @depositSchemeReference.
  ///
  /// In en, this message translates to:
  /// **'Scheme reference'**
  String get depositSchemeReference;

  /// No description provided for @depositHeldBy.
  ///
  /// In en, this message translates to:
  /// **'Recorded holder'**
  String get depositHeldBy;

  /// No description provided for @depositRefundDue.
  ///
  /// In en, this message translates to:
  /// **'Refund due date'**
  String get depositRefundDue;

  /// No description provided for @depositPaymentPending.
  ///
  /// In en, this message translates to:
  /// **'Payment is pending provider confirmation.'**
  String get depositPaymentPending;

  /// No description provided for @depositLoadError.
  ///
  /// In en, this message translates to:
  /// **'Could not load deposit information: {error}'**
  String depositLoadError(Object error);

  /// No description provided for @depositStatusExpected.
  ///
  /// In en, this message translates to:
  /// **'Expected'**
  String get depositStatusExpected;

  /// No description provided for @depositStatusPartial.
  ///
  /// In en, this message translates to:
  /// **'Partially received'**
  String get depositStatusPartial;

  /// No description provided for @depositStatusReceived.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get depositStatusReceived;

  /// No description provided for @depositTransactionReceived.
  ///
  /// In en, this message translates to:
  /// **'Payment received'**
  String get depositTransactionReceived;

  /// No description provided for @depositTransactionRefunded.
  ///
  /// In en, this message translates to:
  /// **'Refund'**
  String get depositTransactionRefunded;

  /// No description provided for @depositTransactionDeducted.
  ///
  /// In en, this message translates to:
  /// **'Deduction'**
  String get depositTransactionDeducted;

  /// No description provided for @depositTransactionReleased.
  ///
  /// In en, this message translates to:
  /// **'Released'**
  String get depositTransactionReleased;

  /// No description provided for @discoverHomes.
  ///
  /// In en, this message translates to:
  /// **'Discover homes'**
  String get discoverHomes;

  /// No description provided for @downloadReceipt.
  ///
  /// In en, this message translates to:
  /// **'Download Receipt'**
  String get downloadReceipt;

  /// No description provided for @downloadReceipts.
  ///
  /// In en, this message translates to:
  /// **'Download Receipts'**
  String get downloadReceipts;

  /// No description provided for @dueDate.
  ///
  /// In en, this message translates to:
  /// **'Due Date'**
  String get dueDate;

  /// No description provided for @edit.
  ///
  /// In en, this message translates to:
  /// **'Edit'**
  String get edit;

  /// No description provided for @editSavedSearch.
  ///
  /// In en, this message translates to:
  /// **'Edit Saved Search'**
  String get editSavedSearch;

  /// No description provided for @enquire.
  ///
  /// In en, this message translates to:
  /// **'Enquire'**
  String get enquire;

  /// No description provided for @failedToLoadDashboard.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Dashboard'**
  String get failedToLoadDashboard;

  /// No description provided for @failedToLoadInvoice.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Invoice'**
  String get failedToLoadInvoice;

  /// No description provided for @failedToLoadInvoices.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Invoices'**
  String get failedToLoadInvoices;

  /// No description provided for @failedToLoadPaymentHistory.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Payment History'**
  String get failedToLoadPaymentHistory;

  /// No description provided for @failedToLoadProviders.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Providers'**
  String get failedToLoadProviders;

  /// No description provided for @failedToLoadReceipts.
  ///
  /// In en, this message translates to:
  /// **'Failed To Load Receipts'**
  String get failedToLoadReceipts;

  /// No description provided for @featuredLoadError.
  ///
  /// In en, this message translates to:
  /// **'Featured Load Error'**
  String get featuredLoadError;

  /// No description provided for @filters.
  ///
  /// In en, this message translates to:
  /// **'Filters'**
  String get filters;

  /// No description provided for @financialStatement.
  ///
  /// In en, this message translates to:
  /// **'Financial Statement'**
  String get financialStatement;

  /// No description provided for @furnished.
  ///
  /// In en, this message translates to:
  /// **'Furnished'**
  String get furnished;

  /// No description provided for @furnishing.
  ///
  /// In en, this message translates to:
  /// **'Furnishing'**
  String get furnishing;

  /// No description provided for @gallery.
  ///
  /// In en, this message translates to:
  /// **'Gallery'**
  String get gallery;

  /// No description provided for @howOftenToAlert.
  ///
  /// In en, this message translates to:
  /// **'How Often To Alert'**
  String get howOftenToAlert;

  /// No description provided for @iHavePaid.
  ///
  /// In en, this message translates to:
  /// **'I Have Paid'**
  String get iHavePaid;

  /// No description provided for @initiating.
  ///
  /// In en, this message translates to:
  /// **'Initiating'**
  String get initiating;

  /// No description provided for @invoiceAlreadyPaid.
  ///
  /// In en, this message translates to:
  /// **'Invoice Already Paid'**
  String get invoiceAlreadyPaid;

  /// No description provided for @invoiceDescription.
  ///
  /// In en, this message translates to:
  /// **'Invoice Description'**
  String get invoiceDescription;

  /// No description provided for @invoiceItems.
  ///
  /// In en, this message translates to:
  /// **'Invoice Items'**
  String get invoiceItems;

  /// No description provided for @invoiceItemsSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Invoice Items Subtitle'**
  String get invoiceItemsSubtitle;

  /// No description provided for @invoiceNotPayable.
  ///
  /// In en, this message translates to:
  /// **'Invoice Not Payable'**
  String get invoiceNotPayable;

  /// No description provided for @invoiceReference.
  ///
  /// In en, this message translates to:
  /// **'Invoice Reference'**
  String get invoiceReference;

  /// No description provided for @invoices.
  ///
  /// In en, this message translates to:
  /// **'Invoices'**
  String get invoices;

  /// No description provided for @issuedDate.
  ///
  /// In en, this message translates to:
  /// **'Issued Date'**
  String get issuedDate;

  /// No description provided for @keep.
  ///
  /// In en, this message translates to:
  /// **'Keep'**
  String get keep;

  /// No description provided for @listedBy.
  ///
  /// In en, this message translates to:
  /// **'Listed By'**
  String get listedBy;

  /// No description provided for @listingDetails.
  ///
  /// In en, this message translates to:
  /// **'Listing Details'**
  String get listingDetails;

  /// No description provided for @location.
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get location;

  /// No description provided for @locationNotSet.
  ///
  /// In en, this message translates to:
  /// **'Could not load your rental journey.'**
  String get locationNotSet;

  /// No description provided for @makePayment.
  ///
  /// In en, this message translates to:
  /// **'Make Payment'**
  String get makePayment;

  /// No description provided for @mapPreviewUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Map Preview Unavailable'**
  String get mapPreviewUnavailable;

  /// No description provided for @markAllRead.
  ///
  /// In en, this message translates to:
  /// **'Mark All Read'**
  String get markAllRead;

  /// No description provided for @markAsRead.
  ///
  /// In en, this message translates to:
  /// **'Mark As Read'**
  String get markAsRead;

  /// No description provided for @maxPrice.
  ///
  /// In en, this message translates to:
  /// **'Max Price'**
  String get maxPrice;

  /// No description provided for @message.
  ///
  /// In en, this message translates to:
  /// **'Message landlord'**
  String get message;

  /// No description provided for @minPrice.
  ///
  /// In en, this message translates to:
  /// **'Min Price'**
  String get minPrice;

  /// No description provided for @nameThisSearch.
  ///
  /// In en, this message translates to:
  /// **'Name This Search'**
  String get nameThisSearch;

  /// No description provided for @neighbourhood.
  ///
  /// In en, this message translates to:
  /// **'Neighbourhood'**
  String get neighbourhood;

  /// No description provided for @newest.
  ///
  /// In en, this message translates to:
  /// **'Newest'**
  String get newest;

  /// No description provided for @noHomesMatch.
  ///
  /// In en, this message translates to:
  /// **'No homes match your search'**
  String get noHomesMatch;

  /// No description provided for @noInvoices.
  ///
  /// In en, this message translates to:
  /// **'No invoices yet'**
  String get noInvoices;

  /// No description provided for @noNotifications.
  ///
  /// In en, this message translates to:
  /// **'No Notifications'**
  String get noNotifications;

  /// No description provided for @noNotificationsDescription.
  ///
  /// In en, this message translates to:
  /// **'No Notifications Description'**
  String get noNotificationsDescription;

  /// No description provided for @noPaymentHistory.
  ///
  /// In en, this message translates to:
  /// **'No Payment History'**
  String get noPaymentHistory;

  /// No description provided for @noPaymentMethods.
  ///
  /// In en, this message translates to:
  /// **'No payment methods available'**
  String get noPaymentMethods;

  /// No description provided for @noReceipts.
  ///
  /// In en, this message translates to:
  /// **'No Receipts'**
  String get noReceipts;

  /// No description provided for @noSavedHomesYet.
  ///
  /// In en, this message translates to:
  /// **'No saved homes yet'**
  String get noSavedHomesYet;

  /// No description provided for @noSavedLocationDescription.
  ///
  /// In en, this message translates to:
  /// **'Saved homes'**
  String get noSavedLocationDescription;

  /// No description provided for @noSavedSearchesYet.
  ///
  /// In en, this message translates to:
  /// **'No saved searches yet'**
  String get noSavedSearchesYet;

  /// No description provided for @notificationsTitle.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notificationsTitle;

  /// No description provided for @notificationPreferences.
  ///
  /// In en, this message translates to:
  /// **'Notification preferences'**
  String get notificationPreferences;

  /// No description provided for @homeMaintenance.
  ///
  /// In en, this message translates to:
  /// **'Home maintenance'**
  String get homeMaintenance;

  /// No description provided for @homeMaintenanceEmpty.
  ///
  /// In en, this message translates to:
  /// **'No maintenance jobs yet'**
  String get homeMaintenanceEmpty;

  /// No description provided for @inspectionReport.
  ///
  /// In en, this message translates to:
  /// **'Inspection report'**
  String get inspectionReport;

  /// No description provided for @safetyConcerns.
  ///
  /// In en, this message translates to:
  /// **'Safety concerns'**
  String get safetyConcerns;

  /// No description provided for @approve.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get approve;

  /// No description provided for @reject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get reject;

  /// No description provided for @confirmCompletion.
  ///
  /// In en, this message translates to:
  /// **'Confirm completion'**
  String get confirmCompletion;

  /// No description provided for @recordInspection.
  ///
  /// In en, this message translates to:
  /// **'Record inspection'**
  String get recordInspection;

  /// No description provided for @startWork.
  ///
  /// In en, this message translates to:
  /// **'Start work'**
  String get startWork;

  /// No description provided for @qualityCheck.
  ///
  /// In en, this message translates to:
  /// **'Quality check'**
  String get qualityCheck;

  /// No description provided for @cleaningOperations.
  ///
  /// In en, this message translates to:
  /// **'Cleaning & property care'**
  String get cleaningOperations;

  /// No description provided for @cleaningOperationsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No cleaning jobs yet'**
  String get cleaningOperationsEmpty;

  /// No description provided for @assessmentReport.
  ///
  /// In en, this message translates to:
  /// **'Assessment report'**
  String get assessmentReport;

  /// No description provided for @recordAssessment.
  ///
  /// In en, this message translates to:
  /// **'Record assessment'**
  String get recordAssessment;

  /// No description provided for @checklist.
  ///
  /// In en, this message translates to:
  /// **'Checklist'**
  String get checklist;

  /// No description provided for @installationOperations.
  ///
  /// In en, this message translates to:
  /// **'Installation & technical services'**
  String get installationOperations;

  /// No description provided for @installationOperationsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No installation jobs yet'**
  String get installationOperationsEmpty;

  /// No description provided for @finishingOperations.
  ///
  /// In en, this message translates to:
  /// **'Finishing & building services'**
  String get finishingOperations;

  /// No description provided for @finishingOperationsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No finishing jobs yet'**
  String get finishingOperationsEmpty;

  /// No description provided for @materials.
  ///
  /// In en, this message translates to:
  /// **'Materials & finishes'**
  String get materials;

  /// No description provided for @workPlan.
  ///
  /// In en, this message translates to:
  /// **'Work plan'**
  String get workPlan;

  /// No description provided for @qualityInspection.
  ///
  /// In en, this message translates to:
  /// **'Quality inspection'**
  String get qualityInspection;

  /// No description provided for @addMaterials.
  ///
  /// In en, this message translates to:
  /// **'Add materials'**
  String get addMaterials;

  /// No description provided for @inspectionName.
  ///
  /// In en, this message translates to:
  /// **'Inspection name'**
  String get inspectionName;

  /// No description provided for @finishOrSpec.
  ///
  /// In en, this message translates to:
  /// **'Finish / specification'**
  String get finishOrSpec;

  /// No description provided for @startInspection.
  ///
  /// In en, this message translates to:
  /// **'Start inspection'**
  String get startInspection;

  /// No description provided for @installationPlan.
  ///
  /// In en, this message translates to:
  /// **'Installation plan'**
  String get installationPlan;

  /// No description provided for @deliverables.
  ///
  /// In en, this message translates to:
  /// **'Deliverables'**
  String get deliverables;

  /// No description provided for @equipment.
  ///
  /// In en, this message translates to:
  /// **'Equipment'**
  String get equipment;

  /// No description provided for @testingCommissioning.
  ///
  /// In en, this message translates to:
  /// **'Testing & commissioning'**
  String get testingCommissioning;

  /// No description provided for @addPlan.
  ///
  /// In en, this message translates to:
  /// **'Add plan'**
  String get addPlan;

  /// No description provided for @summary.
  ///
  /// In en, this message translates to:
  /// **'Summary'**
  String get summary;

  /// No description provided for @addEquipment.
  ///
  /// In en, this message translates to:
  /// **'Add equipment'**
  String get addEquipment;

  /// No description provided for @description.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get description;

  /// No description provided for @quantity.
  ///
  /// In en, this message translates to:
  /// **'Quantity'**
  String get quantity;

  /// No description provided for @serialOrId.
  ///
  /// In en, this message translates to:
  /// **'Serial / ID'**
  String get serialOrId;

  /// No description provided for @recordTest.
  ///
  /// In en, this message translates to:
  /// **'Record test'**
  String get recordTest;

  /// No description provided for @testName.
  ///
  /// In en, this message translates to:
  /// **'Test name'**
  String get testName;

  /// No description provided for @outcome.
  ///
  /// In en, this message translates to:
  /// **'Outcome'**
  String get outcome;

  /// No description provided for @uploadEvidence.
  ///
  /// In en, this message translates to:
  /// **'Upload evidence'**
  String get uploadEvidence;

  /// No description provided for @documentId.
  ///
  /// In en, this message translates to:
  /// **'Document ID'**
  String get documentId;

  /// No description provided for @evidenceKind.
  ///
  /// In en, this message translates to:
  /// **'Evidence kind'**
  String get evidenceKind;

  /// No description provided for @assignStaff.
  ///
  /// In en, this message translates to:
  /// **'Assign staff'**
  String get assignStaff;

  /// No description provided for @staffUserId.
  ///
  /// In en, this message translates to:
  /// **'Staff user ID'**
  String get staffUserId;

  /// No description provided for @label.
  ///
  /// In en, this message translates to:
  /// **'Label'**
  String get label;

  /// No description provided for @staff.
  ///
  /// In en, this message translates to:
  /// **'Staff'**
  String get staff;

  /// No description provided for @startTesting.
  ///
  /// In en, this message translates to:
  /// **'Start testing'**
  String get startTesting;

  /// No description provided for @readyForHandover.
  ///
  /// In en, this message translates to:
  /// **'Ready for handover'**
  String get readyForHandover;

  /// No description provided for @messages.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get messages;

  /// No description provided for @saved.
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get saved;

  /// No description provided for @tenants.
  ///
  /// In en, this message translates to:
  /// **'Tenants'**
  String get tenants;

  /// No description provided for @applications.
  ///
  /// In en, this message translates to:
  /// **'Applications'**
  String get applications;

  /// No description provided for @tasks.
  ///
  /// In en, this message translates to:
  /// **'Tasks'**
  String get tasks;

  /// No description provided for @inspections.
  ///
  /// In en, this message translates to:
  /// **'Inspections'**
  String get inspections;

  /// No description provided for @jobs.
  ///
  /// In en, this message translates to:
  /// **'Jobs'**
  String get jobs;

  /// No description provided for @schedule.
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get schedule;

  /// No description provided for @orders.
  ///
  /// In en, this message translates to:
  /// **'Orders'**
  String get orders;

  /// No description provided for @requests.
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get requests;

  /// No description provided for @searchMessages.
  ///
  /// In en, this message translates to:
  /// **'Search messages'**
  String get searchMessages;

  /// No description provided for @noConversations.
  ///
  /// In en, this message translates to:
  /// **'No conversations yet'**
  String get noConversations;

  /// No description provided for @noConversationsDescription.
  ///
  /// In en, this message translates to:
  /// **'Messages from your property and service activity will appear here.'**
  String get noConversationsDescription;

  /// No description provided for @couldNotLoadMessages.
  ///
  /// In en, this message translates to:
  /// **'Could not load messages. Please try again.'**
  String get couldNotLoadMessages;

  /// No description provided for @participants.
  ///
  /// In en, this message translates to:
  /// **'participants'**
  String get participants;

  /// No description provided for @alerts.
  ///
  /// In en, this message translates to:
  /// **'Alerts'**
  String get alerts;

  /// No description provided for @queue.
  ///
  /// In en, this message translates to:
  /// **'Queue'**
  String get queue;

  /// No description provided for @compliance.
  ///
  /// In en, this message translates to:
  /// **'Compliance'**
  String get compliance;

  /// No description provided for @contactProvider.
  ///
  /// In en, this message translates to:
  /// **'Contact provider'**
  String get contactProvider;

  /// No description provided for @noMessages.
  ///
  /// In en, this message translates to:
  /// **'No messages yet'**
  String get noMessages;

  /// No description provided for @typeMessage.
  ///
  /// In en, this message translates to:
  /// **'Type a message'**
  String get typeMessage;

  /// No description provided for @notificationCategories.
  ///
  /// In en, this message translates to:
  /// **'Categories'**
  String get notificationCategories;

  /// No description provided for @categorySecurity.
  ///
  /// In en, this message translates to:
  /// **'Account & security'**
  String get categorySecurity;

  /// No description provided for @categoryService.
  ///
  /// In en, this message translates to:
  /// **'Marketplace & service requests'**
  String get categoryService;

  /// No description provided for @categoryOperational.
  ///
  /// In en, this message translates to:
  /// **'Service progress & scheduling'**
  String get categoryOperational;

  /// No description provided for @categoryMarketing.
  ///
  /// In en, this message translates to:
  /// **'Marketing & promotions'**
  String get categoryMarketing;

  /// No description provided for @inAppNotifications.
  ///
  /// In en, this message translates to:
  /// **'In-app'**
  String get inAppNotifications;

  /// No description provided for @securityNotificationsAlwaysOn.
  ///
  /// In en, this message translates to:
  /// **'Essential security notifications are always delivered and cannot be turned off.'**
  String get securityNotificationsAlwaysOn;

  /// No description provided for @outstandingBalance.
  ///
  /// In en, this message translates to:
  /// **'Outstanding Balance'**
  String get outstandingBalance;

  /// No description provided for @pay.
  ///
  /// In en, this message translates to:
  /// **'Pay'**
  String get pay;

  /// No description provided for @payableFromYourTenancy.
  ///
  /// In en, this message translates to:
  /// **'Payable From Your Tenancy'**
  String get payableFromYourTenancy;

  /// No description provided for @payInvoice.
  ///
  /// In en, this message translates to:
  /// **'Pay Invoice'**
  String get payInvoice;

  /// No description provided for @paymentCompleted.
  ///
  /// In en, this message translates to:
  /// **'Payment Completed'**
  String get paymentCompleted;

  /// No description provided for @paymentConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Payment Confirmed'**
  String get paymentConfirmed;

  /// No description provided for @paymentConfirmedByProvider.
  ///
  /// In en, this message translates to:
  /// **'Payment Confirmed By Provider'**
  String get paymentConfirmedByProvider;

  /// No description provided for @paymentDidNotComplete.
  ///
  /// In en, this message translates to:
  /// **'Payment Did Not Complete'**
  String get paymentDidNotComplete;

  /// No description provided for @paymentFailed.
  ///
  /// In en, this message translates to:
  /// **'Payment Failed'**
  String get paymentFailed;

  /// No description provided for @paymentHistory.
  ///
  /// In en, this message translates to:
  /// **'Payment history'**
  String get paymentHistory;

  /// No description provided for @paymentHistorySubtitle.
  ///
  /// In en, this message translates to:
  /// **'Payment History Subtitle'**
  String get paymentHistorySubtitle;

  /// No description provided for @paymentNotConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Payment Not Confirmed'**
  String get paymentNotConfirmed;

  /// No description provided for @paymentPending.
  ///
  /// In en, this message translates to:
  /// **'Payment Pending'**
  String get paymentPending;

  /// No description provided for @payNow.
  ///
  /// In en, this message translates to:
  /// **'Pay Now'**
  String get payNow;

  /// No description provided for @payOutstandingBalance.
  ///
  /// In en, this message translates to:
  /// **'Pay Outstanding Balance'**
  String get payOutstandingBalance;

  /// No description provided for @petPolicy.
  ///
  /// In en, this message translates to:
  /// **'Pet Policy'**
  String get petPolicy;

  /// No description provided for @phoneNumber.
  ///
  /// In en, this message translates to:
  /// **'Phone Number'**
  String get phoneNumber;

  /// No description provided for @priceHighToLow.
  ///
  /// In en, this message translates to:
  /// **'Price high to low'**
  String get priceHighToLow;

  /// No description provided for @priceLowToHigh.
  ///
  /// In en, this message translates to:
  /// **'Price Low To High'**
  String get priceLowToHigh;

  /// No description provided for @priceOnRequest.
  ///
  /// In en, this message translates to:
  /// **'Price on request'**
  String get priceOnRequest;

  /// No description provided for @priceRangeKes.
  ///
  /// In en, this message translates to:
  /// **'Price range (KES)'**
  String get priceRangeKes;

  /// No description provided for @property.
  ///
  /// In en, this message translates to:
  /// **'Property'**
  String get property;

  /// No description provided for @propertyDetails.
  ///
  /// In en, this message translates to:
  /// **'Property Details'**
  String get propertyDetails;

  /// No description provided for @propertyNotFound.
  ///
  /// In en, this message translates to:
  /// **'Property not found.'**
  String get propertyNotFound;

  /// No description provided for @propertyOwner.
  ///
  /// In en, this message translates to:
  /// **'Property owner'**
  String get propertyOwner;

  /// No description provided for @propertySaved.
  ///
  /// In en, this message translates to:
  /// **'Property Saved'**
  String get propertySaved;

  /// No description provided for @propertyType.
  ///
  /// In en, this message translates to:
  /// **'Property type'**
  String get propertyType;

  /// No description provided for @propertyUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This property is no longer available.'**
  String get propertyUnavailable;

  /// No description provided for @propertyUnsaved.
  ///
  /// In en, this message translates to:
  /// **'Property Unsaved'**
  String get propertyUnsaved;

  /// No description provided for @providerAdd.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get providerAdd;

  /// No description provided for @providerAddLocation.
  ///
  /// In en, this message translates to:
  /// **'Add location'**
  String get providerAddLocation;

  /// No description provided for @providerAddService.
  ///
  /// In en, this message translates to:
  /// **'Add service'**
  String get providerAddService;

  /// No description provided for @providerAvailability.
  ///
  /// In en, this message translates to:
  /// **'Operating hours'**
  String get providerAvailability;

  /// No description provided for @providerBaseAmount.
  ///
  /// In en, this message translates to:
  /// **'Base amount (KES)'**
  String get providerBaseAmount;

  /// No description provided for @providerCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get providerCancel;

  /// No description provided for @providerCity.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get providerCity;

  /// No description provided for @providerClosed.
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get providerClosed;

  /// No description provided for @providerCounty.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get providerCounty;

  /// No description provided for @providerDelete.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get providerDelete;

  /// No description provided for @providerError.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong'**
  String get providerError;

  /// No description provided for @providerLatitude.
  ///
  /// In en, this message translates to:
  /// **'Latitude'**
  String get providerLatitude;

  /// No description provided for @providerLocations.
  ///
  /// In en, this message translates to:
  /// **'Locations'**
  String get providerLocations;

  /// No description provided for @providerLongitude.
  ///
  /// In en, this message translates to:
  /// **'Longitude'**
  String get providerLongitude;

  /// No description provided for @providerNoAreas.
  ///
  /// In en, this message translates to:
  /// **'No service areas yet'**
  String get providerNoAreas;

  /// No description provided for @providerNoLocations.
  ///
  /// In en, this message translates to:
  /// **'No locations yet'**
  String get providerNoLocations;

  /// No description provided for @providerNoServices.
  ///
  /// In en, this message translates to:
  /// **'No services yet'**
  String get providerNoServices;

  /// No description provided for @providerPublicLocation.
  ///
  /// In en, this message translates to:
  /// **'Public location'**
  String get providerPublicLocation;

  /// No description provided for @providerRequired.
  ///
  /// In en, this message translates to:
  /// **'Required'**
  String get providerRequired;

  /// No description provided for @providerSave.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get providerSave;

  /// No description provided for @providerSaved.
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get providerSaved;

  /// No description provided for @providerServiceAreas.
  ///
  /// In en, this message translates to:
  /// **'Service areas'**
  String get providerServiceAreas;

  /// No description provided for @providerServiceCategory.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get providerServiceCategory;

  /// No description provided for @providerServices.
  ///
  /// In en, this message translates to:
  /// **'Services'**
  String get providerServices;

  /// No description provided for @providerServiceTitle.
  ///
  /// In en, this message translates to:
  /// **'Service title'**
  String get providerServiceTitle;

  /// No description provided for @providerSetPrimary.
  ///
  /// In en, this message translates to:
  /// **'Set primary'**
  String get providerSetPrimary;

  /// No description provided for @providerStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get providerStatus;

  /// No description provided for @providerTemporaryClosure.
  ///
  /// In en, this message translates to:
  /// **'Temporary closure'**
  String get providerTemporaryClosure;

  /// No description provided for @quickActions.
  ///
  /// In en, this message translates to:
  /// **'Quick Actions'**
  String get quickActions;

  /// No description provided for @quickActionsSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Quick Actions Subtitle'**
  String get quickActionsSubtitle;

  /// No description provided for @readLess.
  ///
  /// In en, this message translates to:
  /// **'Read Less'**
  String get readLess;

  /// No description provided for @readMore.
  ///
  /// In en, this message translates to:
  /// **'Read More'**
  String get readMore;

  /// No description provided for @receipts.
  ///
  /// In en, this message translates to:
  /// **'Receipts'**
  String get receipts;

  /// No description provided for @relatedProperties.
  ///
  /// In en, this message translates to:
  /// **'Related Properties'**
  String get relatedProperties;

  /// No description provided for @relevance.
  ///
  /// In en, this message translates to:
  /// **'Relevance'**
  String get relevance;

  /// No description provided for @remove.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get remove;

  /// No description provided for @removedFromSaved.
  ///
  /// In en, this message translates to:
  /// **'Removed from saved homes.'**
  String get removedFromSaved;

  /// No description provided for @rentalAppDocuments.
  ///
  /// In en, this message translates to:
  /// **'Rental App Documents'**
  String get rentalAppDocuments;

  /// No description provided for @rentalAppOnboarded.
  ///
  /// In en, this message translates to:
  /// **'Rental App Onboarded'**
  String get rentalAppOnboarded;

  /// No description provided for @rentalAppOnboardedDesc.
  ///
  /// In en, this message translates to:
  /// **'Rental App Onboarded Desc'**
  String get rentalAppOnboardedDesc;

  /// No description provided for @rentalAppOutcome.
  ///
  /// In en, this message translates to:
  /// **'Rental App Outcome'**
  String get rentalAppOutcome;

  /// No description provided for @rentalAppPreferredEnd.
  ///
  /// In en, this message translates to:
  /// **'Rental App Preferred End'**
  String get rentalAppPreferredEnd;

  /// No description provided for @rentalAppPreferredStart.
  ///
  /// In en, this message translates to:
  /// **'Rental App Preferred Start'**
  String get rentalAppPreferredStart;

  /// No description provided for @rentalAppProposedRent.
  ///
  /// In en, this message translates to:
  /// **'Rental App Proposed Rent'**
  String get rentalAppProposedRent;

  /// No description provided for @rentalAppRespond.
  ///
  /// In en, this message translates to:
  /// **'Rental App Respond'**
  String get rentalAppRespond;

  /// No description provided for @rentalAppTimeline.
  ///
  /// In en, this message translates to:
  /// **'Rental App Timeline'**
  String get rentalAppTimeline;

  /// No description provided for @rentalAppTitle.
  ///
  /// In en, this message translates to:
  /// **'Rental App Title'**
  String get rentalAppTitle;

  /// No description provided for @rentalAppUploadDocument.
  ///
  /// In en, this message translates to:
  /// **'Upload document'**
  String get rentalAppUploadDocument;

  /// No description provided for @rentalAppWithdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw application'**
  String get rentalAppWithdraw;

  /// No description provided for @rentalListing.
  ///
  /// In en, this message translates to:
  /// **'Rental Listing'**
  String get rentalListing;

  /// No description provided for @reportListing.
  ///
  /// In en, this message translates to:
  /// **'Report Listing'**
  String get reportListing;

  /// No description provided for @requestVisit.
  ///
  /// In en, this message translates to:
  /// **'Request Visit'**
  String get requestVisit;

  /// No description provided for @reset.
  ///
  /// In en, this message translates to:
  /// **'Reset'**
  String get reset;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get retry;

  /// No description provided for @retryAction.
  ///
  /// In en, this message translates to:
  /// **'Retry Action'**
  String get retryAction;

  /// No description provided for @retryPayment.
  ///
  /// In en, this message translates to:
  /// **'Retry Payment'**
  String get retryPayment;

  /// No description provided for @runNow.
  ///
  /// In en, this message translates to:
  /// **'Run now'**
  String get runNow;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @saveCurrentSearch.
  ///
  /// In en, this message translates to:
  /// **'Save Current Search'**
  String get saveCurrentSearch;

  /// No description provided for @savedHomes.
  ///
  /// In en, this message translates to:
  /// **'Saved Homes'**
  String get savedHomes;

  /// No description provided for @savedLocation.
  ///
  /// In en, this message translates to:
  /// **'Saved Location'**
  String get savedLocation;

  /// No description provided for @savedSearches.
  ///
  /// In en, this message translates to:
  /// **'Saved Searches'**
  String get savedSearches;

  /// No description provided for @searchHomes.
  ///
  /// In en, this message translates to:
  /// **'Search homes'**
  String get searchHomes;

  /// No description provided for @searchMatched.
  ///
  /// In en, this message translates to:
  /// **'Search Matched'**
  String get searchMatched;

  /// No description provided for @searchSaved.
  ///
  /// In en, this message translates to:
  /// **'Search Saved'**
  String get searchSaved;

  /// No description provided for @searchUpdated.
  ///
  /// In en, this message translates to:
  /// **'Search Updated'**
  String get searchUpdated;

  /// No description provided for @searchWillBeRemoved.
  ///
  /// In en, this message translates to:
  /// **'Search Will Be Removed'**
  String get searchWillBeRemoved;

  /// No description provided for @sendNotifications.
  ///
  /// In en, this message translates to:
  /// **'Send Notifications'**
  String get sendNotifications;

  /// No description provided for @setLocation.
  ///
  /// In en, this message translates to:
  /// **'Set Location'**
  String get setLocation;

  /// No description provided for @shareNotAvailable.
  ///
  /// In en, this message translates to:
  /// **'Share Not Available'**
  String get shareNotAvailable;

  /// No description provided for @shareProperty.
  ///
  /// In en, this message translates to:
  /// **'Share Property'**
  String get shareProperty;

  /// No description provided for @showAllAmenities.
  ///
  /// In en, this message translates to:
  /// **'Show All Amenities'**
  String get showAllAmenities;

  /// No description provided for @showHomes.
  ///
  /// In en, this message translates to:
  /// **'Show Homes'**
  String get showHomes;

  /// No description provided for @showLessAmenities.
  ///
  /// In en, this message translates to:
  /// **'Show Less Amenities'**
  String get showLessAmenities;

  /// No description provided for @siteVisit.
  ///
  /// In en, this message translates to:
  /// **'Site Visit'**
  String get siteVisit;

  /// No description provided for @siteVisitCancelConfirm.
  ///
  /// In en, this message translates to:
  /// **'Cancel visit'**
  String get siteVisitCancelConfirm;

  /// No description provided for @siteVisitCancelDesc.
  ///
  /// In en, this message translates to:
  /// **'Site visit cancel desc'**
  String get siteVisitCancelDesc;

  /// No description provided for @siteVisitCancelKeep.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Cancel Keep'**
  String get siteVisitCancelKeep;

  /// No description provided for @siteVisitCancelled.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Cancelled'**
  String get siteVisitCancelled;

  /// No description provided for @siteVisitCancelledSuccess.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Cancelled Success'**
  String get siteVisitCancelledSuccess;

  /// No description provided for @siteVisitCancelTitle.
  ///
  /// In en, this message translates to:
  /// **'Cancel visit'**
  String get siteVisitCancelTitle;

  /// No description provided for @siteVisitCompleted.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Completed'**
  String get siteVisitCompleted;

  /// No description provided for @siteVisitDeclined.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Declined'**
  String get siteVisitDeclined;

  /// No description provided for @siteVisitDurationMin.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Duration Min'**
  String get siteVisitDurationMin;

  /// No description provided for @siteVisitHostNotes.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Host Notes'**
  String get siteVisitHostNotes;

  /// No description provided for @siteVisitMyVisits.
  ///
  /// In en, this message translates to:
  /// **'Site Visit My Visits'**
  String get siteVisitMyVisits;

  /// No description provided for @siteVisitNoShow.
  ///
  /// In en, this message translates to:
  /// **'Site Visit No Show'**
  String get siteVisitNoShow;

  /// No description provided for @siteVisitNoVisits.
  ///
  /// In en, this message translates to:
  /// **'Site Visit No Visits'**
  String get siteVisitNoVisits;

  /// No description provided for @siteVisitNoVisitsDesc.
  ///
  /// In en, this message translates to:
  /// **'No site visits yet'**
  String get siteVisitNoVisitsDesc;

  /// No description provided for @siteVisitOutcome.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Outcome'**
  String get siteVisitOutcome;

  /// No description provided for @siteVisitPending.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Pending'**
  String get siteVisitPending;

  /// No description provided for @siteVisitProperty.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Property'**
  String get siteVisitProperty;

  /// No description provided for @siteVisitRequestError.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Request Error'**
  String get siteVisitRequestError;

  /// No description provided for @siteVisitRequestVisit.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Request Visit'**
  String get siteVisitRequestVisit;

  /// No description provided for @siteVisitRescheduled.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Rescheduled'**
  String get siteVisitRescheduled;

  /// No description provided for @siteVisitRescheduledSuccess.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Rescheduled Success'**
  String get siteVisitRescheduledSuccess;

  /// No description provided for @siteVisitRescheduleSubmit.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Reschedule Submit'**
  String get siteVisitRescheduleSubmit;

  /// No description provided for @siteVisitSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Submitted'**
  String get siteVisitSubmitted;

  /// No description provided for @siteVisitTitle.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Title'**
  String get siteVisitTitle;

  /// No description provided for @siteVisitUpcoming.
  ///
  /// In en, this message translates to:
  /// **'Upcoming'**
  String get siteVisitUpcoming;

  /// No description provided for @siteVisitVisitDetails.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Visit Details'**
  String get siteVisitVisitDetails;

  /// No description provided for @siteVisitVisitorNotes.
  ///
  /// In en, this message translates to:
  /// **'Site Visit Visitor Notes'**
  String get siteVisitVisitorNotes;

  /// No description provided for @smoking.
  ///
  /// In en, this message translates to:
  /// **'Smoking'**
  String get smoking;

  /// No description provided for @statement.
  ///
  /// In en, this message translates to:
  /// **'Statement'**
  String get statement;

  /// No description provided for @status.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get status;

  /// No description provided for @tapHeartSaveHome.
  ///
  /// In en, this message translates to:
  /// **'Tap the heart on any listing to save it here.'**
  String get tapHeartSaveHome;

  /// No description provided for @transactionReference.
  ///
  /// In en, this message translates to:
  /// **'Transaction Reference'**
  String get transactionReference;

  /// No description provided for @tryAgain.
  ///
  /// In en, this message translates to:
  /// **'Try Again'**
  String get tryAgain;

  /// No description provided for @tryDifferentMethod.
  ///
  /// In en, this message translates to:
  /// **'Try Different Method'**
  String get tryDifferentMethod;

  /// No description provided for @tryWideningFilters.
  ///
  /// In en, this message translates to:
  /// **'Try Widening Filters'**
  String get tryWideningFilters;

  /// No description provided for @turnOffAlerts.
  ///
  /// In en, this message translates to:
  /// **'Turn off'**
  String get turnOffAlerts;

  /// No description provided for @turnOnAlerts.
  ///
  /// In en, this message translates to:
  /// **'Turn on'**
  String get turnOnAlerts;

  /// No description provided for @unfurnished.
  ///
  /// In en, this message translates to:
  /// **'Unfurnished'**
  String get unfurnished;

  /// No description provided for @unit.
  ///
  /// In en, this message translates to:
  /// **'Unit'**
  String get unit;

  /// No description provided for @unpaidInvoices.
  ///
  /// In en, this message translates to:
  /// **'Unpaid Invoices'**
  String get unpaidInvoices;

  /// No description provided for @viewAllPayments.
  ///
  /// In en, this message translates to:
  /// **'View All Payments'**
  String get viewAllPayments;

  /// No description provided for @viewAllPaymentsSubtitle.
  ///
  /// In en, this message translates to:
  /// **'View All Payments Subtitle'**
  String get viewAllPaymentsSubtitle;

  /// No description provided for @viewAndPayInvoices.
  ///
  /// In en, this message translates to:
  /// **'View And Pay Invoices'**
  String get viewAndPayInvoices;

  /// No description provided for @viewInvoices.
  ///
  /// In en, this message translates to:
  /// **'View Invoices'**
  String get viewInvoices;

  /// No description provided for @viewOnMap.
  ///
  /// In en, this message translates to:
  /// **'View On Map'**
  String get viewOnMap;

  /// No description provided for @viewPaymentHistory.
  ///
  /// In en, this message translates to:
  /// **'View Payment History'**
  String get viewPaymentHistory;

  /// No description provided for @viewReceipt.
  ///
  /// In en, this message translates to:
  /// **'View Receipt'**
  String get viewReceipt;

  /// No description provided for @waitingForStkPush.
  ///
  /// In en, this message translates to:
  /// **'Waiting For Stk Push'**
  String get waitingForStkPush;

  /// No description provided for @welcomeGuest.
  ///
  /// In en, this message translates to:
  /// **'Welcome to GetKeja'**
  String get welcomeGuest;

  /// No description provided for @yourTenancy.
  ///
  /// In en, this message translates to:
  /// **'Your Tenancy'**
  String get yourTenancy;

  /// No description provided for @providerOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get providerOpen;

  /// No description provided for @providerClose.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get providerClose;

  /// No description provided for @providerDeleted.
  ///
  /// In en, this message translates to:
  /// **'Deleted'**
  String get providerDeleted;

  /// No description provided for @compareSelectedCount.
  ///
  /// In en, this message translates to:
  /// **'{count} of {max} properties selected'**
  String compareSelectedCount(int count, int max);

  /// No description provided for @compareSavedAll.
  ///
  /// In en, this message translates to:
  /// **'Saved {count} homes'**
  String compareSavedAll(int count);

  /// No description provided for @welcomeBack.
  ///
  /// In en, this message translates to:
  /// **'Welcome back, {name}'**
  String welcomeBack(String name);

  /// No description provided for @couldNotSaveSearch.
  ///
  /// In en, this message translates to:
  /// **'Could not save search: {error}'**
  String couldNotSaveSearch(String error);

  /// No description provided for @homesFoundCount.
  ///
  /// In en, this message translates to:
  /// **'{count} homes found'**
  String homesFoundCount(int count);

  /// No description provided for @accepted.
  ///
  /// In en, this message translates to:
  /// **'Accepted'**
  String get accepted;

  /// No description provided for @acknowledge.
  ///
  /// In en, this message translates to:
  /// **'Acknowledge'**
  String get acknowledge;

  /// No description provided for @activeJobs.
  ///
  /// In en, this message translates to:
  /// **'Active jobs'**
  String get activeJobs;

  /// No description provided for @adminComplaintQueue.
  ///
  /// In en, this message translates to:
  /// **'Admin complaint queue'**
  String get adminComplaintQueue;

  /// No description provided for @assignedJobs.
  ///
  /// In en, this message translates to:
  /// **'Assigned jobs'**
  String get assignedJobs;

  /// No description provided for @averageRating.
  ///
  /// In en, this message translates to:
  /// **'Average rating'**
  String get averageRating;

  /// No description provided for @awaitingConfirmation.
  ///
  /// In en, this message translates to:
  /// **'Awaiting confirmation'**
  String get awaitingConfirmation;

  /// No description provided for @byDomain.
  ///
  /// In en, this message translates to:
  /// **'By service'**
  String get byDomain;

  /// No description provided for @cancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get cancelled;

  /// No description provided for @complaintDetail.
  ///
  /// In en, this message translates to:
  /// **'Complaint details'**
  String get complaintDetail;

  /// No description provided for @complaints.
  ///
  /// In en, this message translates to:
  /// **'Complaints'**
  String get complaints;

  /// No description provided for @completed.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get completed;

  /// No description provided for @completedJobs.
  ///
  /// In en, this message translates to:
  /// **'Completed jobs'**
  String get completedJobs;

  /// No description provided for @conversation.
  ///
  /// In en, this message translates to:
  /// **'Conversation'**
  String get conversation;

  /// No description provided for @correctiveAction.
  ///
  /// In en, this message translates to:
  /// **'Corrective action'**
  String get correctiveAction;

  /// No description provided for @correctiveActions.
  ///
  /// In en, this message translates to:
  /// **'Corrective actions'**
  String get correctiveActions;

  /// No description provided for @feedback.
  ///
  /// In en, this message translates to:
  /// **'Feedback'**
  String get feedback;

  /// No description provided for @internalNotes.
  ///
  /// In en, this message translates to:
  /// **'Internal notes'**
  String get internalNotes;

  /// No description provided for @jobsCreated.
  ///
  /// In en, this message translates to:
  /// **'Jobs created'**
  String get jobsCreated;

  /// No description provided for @myComplaints.
  ///
  /// In en, this message translates to:
  /// **'My complaints'**
  String get myComplaints;

  /// No description provided for @myReviews.
  ///
  /// In en, this message translates to:
  /// **'My reviews'**
  String get myReviews;

  /// No description provided for @newEligibleRequests.
  ///
  /// In en, this message translates to:
  /// **'New eligible requests'**
  String get newEligibleRequests;

  /// No description provided for @noComplaints.
  ///
  /// In en, this message translates to:
  /// **'No complaints'**
  String get noComplaints;

  /// No description provided for @noData.
  ///
  /// In en, this message translates to:
  /// **'No data'**
  String get noData;

  /// No description provided for @noReviews.
  ///
  /// In en, this message translates to:
  /// **'No reviews yet'**
  String get noReviews;

  /// No description provided for @openComplaint.
  ///
  /// In en, this message translates to:
  /// **'Open complaint'**
  String get openComplaint;

  /// No description provided for @operationalReport.
  ///
  /// In en, this message translates to:
  /// **'Operational report'**
  String get operationalReport;

  /// No description provided for @organizationView.
  ///
  /// In en, this message translates to:
  /// **'Organization view'**
  String get organizationView;

  /// No description provided for @overdueOrInterrupted.
  ///
  /// In en, this message translates to:
  /// **'Overdue or interrupted'**
  String get overdueOrInterrupted;

  /// No description provided for @overview.
  ///
  /// In en, this message translates to:
  /// **'Overview'**
  String get overview;

  /// No description provided for @pendingQuotations.
  ///
  /// In en, this message translates to:
  /// **'Pending quotations'**
  String get pendingQuotations;

  /// No description provided for @proposeResolution.
  ///
  /// In en, this message translates to:
  /// **'Propose resolution'**
  String get proposeResolution;

  /// No description provided for @providerDashboard.
  ///
  /// In en, this message translates to:
  /// **'Provider dashboard'**
  String get providerDashboard;

  /// No description provided for @providerResponse.
  ///
  /// In en, this message translates to:
  /// **'Provider response'**
  String get providerResponse;

  /// No description provided for @quickLinks.
  ///
  /// In en, this message translates to:
  /// **'Quick links'**
  String get quickLinks;

  /// No description provided for @quotations.
  ///
  /// In en, this message translates to:
  /// **'Quotations'**
  String get quotations;

  /// No description provided for @recordCorrective.
  ///
  /// In en, this message translates to:
  /// **'Record corrective action'**
  String get recordCorrective;

  /// No description provided for @reports.
  ///
  /// In en, this message translates to:
  /// **'Reports'**
  String get reports;

  /// No description provided for @resolve.
  ///
  /// In en, this message translates to:
  /// **'Resolve'**
  String get resolve;

  /// No description provided for @respondToReview.
  ///
  /// In en, this message translates to:
  /// **'Respond to review'**
  String get respondToReview;

  /// No description provided for @reviews.
  ///
  /// In en, this message translates to:
  /// **'Reviews'**
  String get reviews;

  /// No description provided for @scheduledToday.
  ///
  /// In en, this message translates to:
  /// **'Scheduled today'**
  String get scheduledToday;

  /// No description provided for @send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get send;

  /// No description provided for @serviceDomain.
  ///
  /// In en, this message translates to:
  /// **'Service'**
  String get serviceDomain;

  /// No description provided for @servicePerformance.
  ///
  /// In en, this message translates to:
  /// **'Service performance'**
  String get servicePerformance;

  /// No description provided for @staffWorkload.
  ///
  /// In en, this message translates to:
  /// **'Staff workload'**
  String get staffWorkload;

  /// No description provided for @submit.
  ///
  /// In en, this message translates to:
  /// **'Submit'**
  String get submit;

  /// No description provided for @submitReview.
  ///
  /// In en, this message translates to:
  /// **'Submit review'**
  String get submitReview;

  /// No description provided for @unauthorized.
  ///
  /// In en, this message translates to:
  /// **'You are not authorized to view this.'**
  String get unauthorized;

  /// No description provided for @unresolvedComplaints.
  ///
  /// In en, this message translates to:
  /// **'Unresolved complaints'**
  String get unresolvedComplaints;

  /// No description provided for @providerSetup.
  ///
  /// In en, this message translates to:
  /// **'Provider setup'**
  String get providerSetup;

  /// No description provided for @onboarding.
  ///
  /// In en, this message translates to:
  /// **'Onboarding'**
  String get onboarding;

  /// No description provided for @organizations.
  ///
  /// In en, this message translates to:
  /// **'Organizations'**
  String get organizations;

  /// No description provided for @services.
  ///
  /// In en, this message translates to:
  /// **'Services'**
  String get services;

  /// No description provided for @locations.
  ///
  /// In en, this message translates to:
  /// **'Locations'**
  String get locations;

  /// No description provided for @serviceAreas.
  ///
  /// In en, this message translates to:
  /// **'Service areas'**
  String get serviceAreas;

  /// No description provided for @availability.
  ///
  /// In en, this message translates to:
  /// **'Availability'**
  String get availability;

  /// No description provided for @marketplace.
  ///
  /// In en, this message translates to:
  /// **'Marketplace'**
  String get marketplace;

  /// No description provided for @marketplaceWelcome.
  ///
  /// In en, this message translates to:
  /// **'Find services for your home'**
  String get marketplaceWelcome;

  /// No description provided for @marketplaceBrowsePrompt.
  ///
  /// In en, this message translates to:
  /// **'Choose a service or search by task.'**
  String get marketplaceBrowsePrompt;

  /// No description provided for @marketplaceSearchHint.
  ///
  /// In en, this message translates to:
  /// **'Search services or tasks'**
  String get marketplaceSearchHint;

  /// No description provided for @marketplaceClearSearch.
  ///
  /// In en, this message translates to:
  /// **'Clear search'**
  String get marketplaceClearSearch;

  /// No description provided for @marketplaceNoSearchResults.
  ///
  /// In en, this message translates to:
  /// **'No services match your search.'**
  String get marketplaceNoSearchResults;

  /// No description provided for @marketplaceCatalogError.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load services. Please try again.'**
  String get marketplaceCatalogError;

  /// No description provided for @marketplaceCatalogRetry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get marketplaceCatalogRetry;

  /// No description provided for @marketplaceCatalogEmpty.
  ///
  /// In en, this message translates to:
  /// **'No services are available right now.'**
  String get marketplaceCatalogEmpty;

  /// No description provided for @marketplaceCatalogUpdate.
  ///
  /// In en, this message translates to:
  /// **'The service list needs an update. Please try again later.'**
  String get marketplaceCatalogUpdate;

  /// No description provided for @marketplaceMyRequests.
  ///
  /// In en, this message translates to:
  /// **'My requests'**
  String get marketplaceMyRequests;

  /// No description provided for @marketplaceFamilyMoving.
  ///
  /// In en, this message translates to:
  /// **'Moving'**
  String get marketplaceFamilyMoving;

  /// No description provided for @marketplaceFamilyCleaning.
  ///
  /// In en, this message translates to:
  /// **'Cleaning'**
  String get marketplaceFamilyCleaning;

  /// No description provided for @marketplaceFamilyGarbage.
  ///
  /// In en, this message translates to:
  /// **'Garbage Collection'**
  String get marketplaceFamilyGarbage;

  /// No description provided for @marketplaceFamilyLaundry.
  ///
  /// In en, this message translates to:
  /// **'Laundry'**
  String get marketplaceFamilyLaundry;

  /// No description provided for @marketplaceFamilyInternetWifi.
  ///
  /// In en, this message translates to:
  /// **'Internet & Wi-Fi'**
  String get marketplaceFamilyInternetWifi;

  /// No description provided for @marketplaceFamilySolar.
  ///
  /// In en, this message translates to:
  /// **'Solar'**
  String get marketplaceFamilySolar;

  /// No description provided for @marketplaceFamilyHomeRepairs.
  ///
  /// In en, this message translates to:
  /// **'Home Repairs'**
  String get marketplaceFamilyHomeRepairs;

  /// No description provided for @marketplaceFamilyFinishing.
  ///
  /// In en, this message translates to:
  /// **'Finishing & Renovation'**
  String get marketplaceFamilyFinishing;

  /// No description provided for @marketplaceFamilyTvCctv.
  ///
  /// In en, this message translates to:
  /// **'TV & CCTV'**
  String get marketplaceFamilyTvCctv;

  /// No description provided for @marketplaceFamilyPestControl.
  ///
  /// In en, this message translates to:
  /// **'Pest Control'**
  String get marketplaceFamilyPestControl;

  /// No description provided for @marketplaceFamilyLandscaping.
  ///
  /// In en, this message translates to:
  /// **'Landscaping & Gardening'**
  String get marketplaceFamilyLandscaping;

  /// No description provided for @marketplaceTenantContextUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Your active tenancy isn\'t linked to service requests yet, so property-based requests are unavailable.'**
  String get marketplaceTenantContextUnavailable;

  /// No description provided for @marketplaceLandlordContextUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Property selection and verification are not available in this marketplace yet, so you cannot submit this request.'**
  String get marketplaceLandlordContextUnavailable;

  /// No description provided for @marketplacePersonalServiceUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This service needs permission for a specific property. You can browse it, but requests are unavailable until that authorization can be verified.'**
  String get marketplacePersonalServiceUnavailable;

  /// No description provided for @marketplaceApprovalWorkflowUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This work requires landlord approval. The marketplace does not have an approval workflow yet, so this request cannot be submitted.'**
  String get marketplaceApprovalWorkflowUnavailable;

  /// No description provided for @marketplaceRoleNotSupported.
  ///
  /// In en, this message translates to:
  /// **'Your account role cannot submit this marketplace request.'**
  String get marketplaceRoleNotSupported;

  /// No description provided for @marketplaceConditionalServiceHint.
  ///
  /// In en, this message translates to:
  /// **'House Seeker requests are limited to Wi-Fi or Internet troubleshooting and portable TV stand or repositioning work. Fixed installation requires property authorization.'**
  String get marketplaceConditionalServiceHint;

  /// No description provided for @marketplaceRequestError.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t submit this request. Please try again later.'**
  String get marketplaceRequestError;

  /// No description provided for @marketplaceLocationError.
  ///
  /// In en, this message translates to:
  /// **'Saved locations couldn\'t be loaded. Check your connection and retry.'**
  String get marketplaceLocationError;

  /// No description provided for @marketplaceLocationRequired.
  ///
  /// In en, this message translates to:
  /// **'Select or save a personal residential location before submitting.'**
  String get marketplaceLocationRequired;

  /// No description provided for @operations.
  ///
  /// In en, this message translates to:
  /// **'Operations'**
  String get operations;

  /// No description provided for @moving.
  ///
  /// In en, this message translates to:
  /// **'Moving'**
  String get moving;

  /// No description provided for @requestService.
  ///
  /// In en, this message translates to:
  /// **'Request service'**
  String get requestService;

  /// No description provided for @requestMove.
  ///
  /// In en, this message translates to:
  /// **'Request a move'**
  String get requestMove;

  /// No description provided for @sendEnquiry.
  ///
  /// In en, this message translates to:
  /// **'Send enquiry'**
  String get sendEnquiry;

  /// No description provided for @messageLandlord.
  ///
  /// In en, this message translates to:
  /// **'Message the landlord'**
  String get messageLandlord;

  /// No description provided for @enquiryMessageHint.
  ///
  /// In en, this message translates to:
  /// **'Tell the landlord about yourself'**
  String get enquiryMessageHint;

  /// No description provided for @enterEnquiryMessage.
  ///
  /// In en, this message translates to:
  /// **'Enter a message'**
  String get enterEnquiryMessage;

  /// No description provided for @enterPhoneNumber.
  ///
  /// In en, this message translates to:
  /// **'Enter a phone number'**
  String get enterPhoneNumber;

  /// No description provided for @enquirySent.
  ///
  /// In en, this message translates to:
  /// **'Enquiry sent.'**
  String get enquirySent;

  /// No description provided for @enquiryFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not send the enquiry. Please try again.'**
  String get enquiryFailed;

  /// No description provided for @rentalAppNoHistory.
  ///
  /// In en, this message translates to:
  /// **'No application updates have been recorded yet.'**
  String get rentalAppNoHistory;

  /// No description provided for @rentalAppWithdrawConfirmTitle.
  ///
  /// In en, this message translates to:
  /// **'Withdraw application?'**
  String get rentalAppWithdrawConfirmTitle;

  /// No description provided for @rentalAppWithdrawConfirmBody.
  ///
  /// In en, this message translates to:
  /// **'The landlord will be notified. This cannot be undone.'**
  String get rentalAppWithdrawConfirmBody;

  /// No description provided for @listingReportSuspicious.
  ///
  /// In en, this message translates to:
  /// **'Suspicious activity'**
  String get listingReportSuspicious;

  /// No description provided for @listingReportIncorrectInfo.
  ///
  /// In en, this message translates to:
  /// **'Incorrect information'**
  String get listingReportIncorrectInfo;

  /// No description provided for @listingReportMisleadingPhotos.
  ///
  /// In en, this message translates to:
  /// **'Misleading photos'**
  String get listingReportMisleadingPhotos;

  /// No description provided for @listingReportUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Unavailable but advertised'**
  String get listingReportUnavailable;

  /// No description provided for @listingReportFraud.
  ///
  /// In en, this message translates to:
  /// **'Suspected fraud'**
  String get listingReportFraud;

  /// No description provided for @listingReportInappropriate.
  ///
  /// In en, this message translates to:
  /// **'Inappropriate content'**
  String get listingReportInappropriate;

  /// No description provided for @listingReportDetails.
  ///
  /// In en, this message translates to:
  /// **'Additional details (optional)'**
  String get listingReportDetails;

  /// No description provided for @listingReportSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Thanks — your report has been submitted.'**
  String get listingReportSubmitted;

  /// No description provided for @listingReportFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not submit the report. Please try again.'**
  String get listingReportFailed;

  /// No description provided for @other.
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get other;

  /// No description provided for @contactPhoneOptional.
  ///
  /// In en, this message translates to:
  /// **'Contact phone (optional)'**
  String get contactPhoneOptional;

  /// No description provided for @messageSubjectOptional.
  ///
  /// In en, this message translates to:
  /// **'Subject (optional)'**
  String get messageSubjectOptional;

  /// No description provided for @sendMessageAction.
  ///
  /// In en, this message translates to:
  /// **'Send message'**
  String get sendMessageAction;

  /// No description provided for @couldNotSendMessage.
  ///
  /// In en, this message translates to:
  /// **'Could not send the message. Please try again.'**
  String get couldNotSendMessage;

  /// No description provided for @enquireAboutHome.
  ///
  /// In en, this message translates to:
  /// **'Enquire about this home'**
  String get enquireAboutHome;

  /// No description provided for @landlordContactHint.
  ///
  /// In en, this message translates to:
  /// **'So the landlord can reach you'**
  String get landlordContactHint;

  /// No description provided for @propertyMessageHint.
  ///
  /// In en, this message translates to:
  /// **'Hi, I am interested in this property'**
  String get propertyMessageHint;

  /// No description provided for @laundry.
  ///
  /// In en, this message translates to:
  /// **'Laundry'**
  String get laundry;

  /// No description provided for @cleaning.
  ///
  /// In en, this message translates to:
  /// **'Cleaning'**
  String get cleaning;

  /// No description provided for @installation.
  ///
  /// In en, this message translates to:
  /// **'Installation'**
  String get installation;

  /// No description provided for @finishing.
  ///
  /// In en, this message translates to:
  /// **'Finishing'**
  String get finishing;

  /// No description provided for @providerRequests.
  ///
  /// In en, this message translates to:
  /// **'Provider requests'**
  String get providerRequests;

  /// No description provided for @billing.
  ///
  /// In en, this message translates to:
  /// **'Billing'**
  String get billing;

  /// No description provided for @billingDashboard.
  ///
  /// In en, this message translates to:
  /// **'Billing dashboard'**
  String get billingDashboard;

  /// No description provided for @billingSchedules.
  ///
  /// In en, this message translates to:
  /// **'Billing schedules'**
  String get billingSchedules;

  /// No description provided for @createBillingSchedule.
  ///
  /// In en, this message translates to:
  /// **'Create billing schedule'**
  String get createBillingSchedule;

  /// No description provided for @billingScheduleDetail.
  ///
  /// In en, this message translates to:
  /// **'Billing schedule detail'**
  String get billingScheduleDetail;

  /// No description provided for @rentTerms.
  ///
  /// In en, this message translates to:
  /// **'Rent terms'**
  String get rentTerms;

  /// No description provided for @invoiceHistory.
  ///
  /// In en, this message translates to:
  /// **'Invoice history'**
  String get invoiceHistory;

  /// No description provided for @rentAmount.
  ///
  /// In en, this message translates to:
  /// **'Rent amount'**
  String get rentAmount;

  /// No description provided for @billingFrequency.
  ///
  /// In en, this message translates to:
  /// **'Billing frequency'**
  String get billingFrequency;

  /// No description provided for @billingDay.
  ///
  /// In en, this message translates to:
  /// **'Billing day'**
  String get billingDay;

  /// No description provided for @firstBillingDate.
  ///
  /// In en, this message translates to:
  /// **'First billing date'**
  String get firstBillingDate;

  /// No description provided for @dueDayOfMonth.
  ///
  /// In en, this message translates to:
  /// **'Due day of month'**
  String get dueDayOfMonth;

  /// No description provided for @gracePeriodDays.
  ///
  /// In en, this message translates to:
  /// **'Grace period days'**
  String get gracePeriodDays;

  /// No description provided for @activateSchedule.
  ///
  /// In en, this message translates to:
  /// **'Activate schedule'**
  String get activateSchedule;

  /// No description provided for @suspendSchedule.
  ///
  /// In en, this message translates to:
  /// **'Suspend schedule'**
  String get suspendSchedule;

  /// No description provided for @resumeSchedule.
  ///
  /// In en, this message translates to:
  /// **'Resume schedule'**
  String get resumeSchedule;

  /// No description provided for @cancelSchedule.
  ///
  /// In en, this message translates to:
  /// **'Cancel schedule'**
  String get cancelSchedule;

  /// No description provided for @previewInvoice.
  ///
  /// In en, this message translates to:
  /// **'Preview invoice'**
  String get previewInvoice;

  /// No description provided for @changeRent.
  ///
  /// In en, this message translates to:
  /// **'Change rent'**
  String get changeRent;

  /// No description provided for @monthly.
  ///
  /// In en, this message translates to:
  /// **'Monthly'**
  String get monthly;

  /// No description provided for @quarterly.
  ///
  /// In en, this message translates to:
  /// **'Quarterly'**
  String get quarterly;

  /// No description provided for @annually.
  ///
  /// In en, this message translates to:
  /// **'Annually'**
  String get annually;

  /// No description provided for @amountDue.
  ///
  /// In en, this message translates to:
  /// **'Amount due'**
  String get amountDue;

  /// No description provided for @billingPeriod.
  ///
  /// In en, this message translates to:
  /// **'Billing period'**
  String get billingPeriod;

  /// No description provided for @noSchedules.
  ///
  /// In en, this message translates to:
  /// **'No billing schedules yet'**
  String get noSchedules;

  /// No description provided for @proratedAmount.
  ///
  /// In en, this message translates to:
  /// **'Prorated amount'**
  String get proratedAmount;

  /// No description provided for @fullPeriod.
  ///
  /// In en, this message translates to:
  /// **'Full period'**
  String get fullPeriod;

  /// No description provided for @partialPeriod.
  ///
  /// In en, this message translates to:
  /// **'Partial period'**
  String get partialPeriod;

  /// No description provided for @voidInvoice.
  ///
  /// In en, this message translates to:
  /// **'Void invoice'**
  String get voidInvoice;

  /// No description provided for @voidReason.
  ///
  /// In en, this message translates to:
  /// **'Reason for voiding'**
  String get voidReason;

  /// No description provided for @scheduleActivated.
  ///
  /// In en, this message translates to:
  /// **'Billing schedule activated'**
  String get scheduleActivated;

  /// No description provided for @scheduleSuspended.
  ///
  /// In en, this message translates to:
  /// **'Billing schedule suspended'**
  String get scheduleSuspended;

  /// No description provided for @scheduleCancelled.
  ///
  /// In en, this message translates to:
  /// **'Billing schedule cancelled'**
  String get scheduleCancelled;

  /// No description provided for @rentUpdated.
  ///
  /// In en, this message translates to:
  /// **'Rent updated'**
  String get rentUpdated;

  /// No description provided for @confirmCancelSchedule.
  ///
  /// In en, this message translates to:
  /// **'Cancel this billing schedule? Future invoices will stop.'**
  String get confirmCancelSchedule;

  /// No description provided for @confirmVoidInvoice.
  ///
  /// In en, this message translates to:
  /// **'Void this invoice? This cannot be undone.'**
  String get confirmVoidInvoice;

  /// No description provided for @scheduleStatusActive.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get scheduleStatusActive;

  /// No description provided for @scheduleStatusPending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get scheduleStatusPending;

  /// No description provided for @scheduleStatusSuspended.
  ///
  /// In en, this message translates to:
  /// **'Suspended'**
  String get scheduleStatusSuspended;

  /// No description provided for @scheduleStatusCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get scheduleStatusCancelled;

  /// No description provided for @invoiceStatusPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get invoiceStatusPaid;

  /// No description provided for @invoiceStatusIssued.
  ///
  /// In en, this message translates to:
  /// **'Issued'**
  String get invoiceStatusIssued;

  /// No description provided for @invoiceStatusOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get invoiceStatusOverdue;

  /// No description provided for @invoiceStatusPartiallyPaid.
  ///
  /// In en, this message translates to:
  /// **'Partially paid'**
  String get invoiceStatusPartiallyPaid;

  /// No description provided for @invoiceStatusVoid.
  ///
  /// In en, this message translates to:
  /// **'Voided'**
  String get invoiceStatusVoid;

  /// No description provided for @upcomingInvoices.
  ///
  /// In en, this message translates to:
  /// **'Upcoming invoices'**
  String get upcomingInvoices;

  /// No description provided for @outstandingAmount.
  ///
  /// In en, this message translates to:
  /// **'Outstanding amount'**
  String get outstandingAmount;

  /// No description provided for @tenancy.
  ///
  /// In en, this message translates to:
  /// **'Tenancy'**
  String get tenancy;

  /// No description provided for @tenant.
  ///
  /// In en, this message translates to:
  /// **'Tenant'**
  String get tenant;

  /// No description provided for @confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirm;

  /// No description provided for @arrears.
  ///
  /// In en, this message translates to:
  /// **'Arrears'**
  String get arrears;

  /// No description provided for @arrearsDashboard.
  ///
  /// In en, this message translates to:
  /// **'Arrears dashboard'**
  String get arrearsDashboard;

  /// No description provided for @myArrears.
  ///
  /// In en, this message translates to:
  /// **'My arrears'**
  String get myArrears;

  /// No description provided for @totalOutstanding.
  ///
  /// In en, this message translates to:
  /// **'Total outstanding'**
  String get totalOutstanding;

  /// No description provided for @ageing.
  ///
  /// In en, this message translates to:
  /// **'Ageing'**
  String get ageing;

  /// No description provided for @noOutstandingInvoices.
  ///
  /// In en, this message translates to:
  /// **'No outstanding invoices.'**
  String get noOutstandingInvoices;

  /// No description provided for @partiallyPaidCount.
  ///
  /// In en, this message translates to:
  /// **'Partially paid'**
  String get partiallyPaidCount;

  /// No description provided for @disputedCount.
  ///
  /// In en, this message translates to:
  /// **'Disputed'**
  String get disputedCount;

  /// No description provided for @invoiceArrears.
  ///
  /// In en, this message translates to:
  /// **'Invoice arrears'**
  String get invoiceArrears;

  /// No description provided for @outstandingLabel.
  ///
  /// In en, this message translates to:
  /// **'Outstanding'**
  String get outstandingLabel;

  /// No description provided for @promises.
  ///
  /// In en, this message translates to:
  /// **'Promises'**
  String get promises;

  /// No description provided for @noPromises.
  ///
  /// In en, this message translates to:
  /// **'No promises recorded.'**
  String get noPromises;

  /// No description provided for @disputes.
  ///
  /// In en, this message translates to:
  /// **'Disputes'**
  String get disputes;

  /// No description provided for @noDisputes.
  ///
  /// In en, this message translates to:
  /// **'No disputes.'**
  String get noDisputes;

  /// No description provided for @promiseToPay.
  ///
  /// In en, this message translates to:
  /// **'Promise'**
  String get promiseToPay;

  /// No description provided for @raiseDispute.
  ///
  /// In en, this message translates to:
  /// **'Dispute'**
  String get raiseDispute;

  /// No description provided for @recordPromise.
  ///
  /// In en, this message translates to:
  /// **'Record promise to pay'**
  String get recordPromise;

  /// No description provided for @amount.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get amount;

  /// No description provided for @expectedDate.
  ///
  /// In en, this message translates to:
  /// **'Expected date (YYYY-MM-DD)'**
  String get expectedDate;

  /// No description provided for @reasonCategory.
  ///
  /// In en, this message translates to:
  /// **'Reason category'**
  String get reasonCategory;

  /// No description provided for @explanation.
  ///
  /// In en, this message translates to:
  /// **'Explanation'**
  String get explanation;

  /// No description provided for @accept.
  ///
  /// In en, this message translates to:
  /// **'Accept'**
  String get accept;

  /// No description provided for @withdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get withdraw;

  /// No description provided for @reminderHistory.
  ///
  /// In en, this message translates to:
  /// **'Reminder history'**
  String get reminderHistory;

  /// No description provided for @noReminders.
  ///
  /// In en, this message translates to:
  /// **'No reminders.'**
  String get noReminders;

  /// No description provided for @noPayments.
  ///
  /// In en, this message translates to:
  /// **'No payments.'**
  String get noPayments;

  /// No description provided for @failedToLoadArrears.
  ///
  /// In en, this message translates to:
  /// **'Failed to load arrears'**
  String get failedToLoadArrears;

  /// No description provided for @loading.
  ///
  /// In en, this message translates to:
  /// **'Loading'**
  String get loading;

  /// No description provided for @expenses.
  ///
  /// In en, this message translates to:
  /// **'Expenses'**
  String get expenses;

  /// No description provided for @expensesDashboard.
  ///
  /// In en, this message translates to:
  /// **'Property expenses'**
  String get expensesDashboard;

  /// No description provided for @expense.
  ///
  /// In en, this message translates to:
  /// **'Expense'**
  String get expense;

  /// No description provided for @createExpense.
  ///
  /// In en, this message translates to:
  /// **'New expense'**
  String get createExpense;

  /// No description provided for @expenseDescription.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get expenseDescription;

  /// No description provided for @expenseAmount.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get expenseAmount;

  /// No description provided for @expenseCurrency.
  ///
  /// In en, this message translates to:
  /// **'Currency'**
  String get expenseCurrency;

  /// No description provided for @expenseDate.
  ///
  /// In en, this message translates to:
  /// **'Expense date'**
  String get expenseDate;

  /// No description provided for @expenseDueDate.
  ///
  /// In en, this message translates to:
  /// **'Due date'**
  String get expenseDueDate;

  /// No description provided for @expenseCategory.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get expenseCategory;

  /// No description provided for @expenseSupplier.
  ///
  /// In en, this message translates to:
  /// **'Supplier'**
  String get expenseSupplier;

  /// No description provided for @expenseReference.
  ///
  /// In en, this message translates to:
  /// **'Reference number'**
  String get expenseReference;

  /// No description provided for @expenseNotes.
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get expenseNotes;

  /// No description provided for @expenseStatus.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get expenseStatus;

  /// No description provided for @recordPayment.
  ///
  /// In en, this message translates to:
  /// **'Record payment'**
  String get recordPayment;

  /// No description provided for @noExpenses.
  ///
  /// In en, this message translates to:
  /// **'No expenses yet.'**
  String get noExpenses;

  /// No description provided for @failedToLoadExpenses.
  ///
  /// In en, this message translates to:
  /// **'Failed to load expenses'**
  String get failedToLoadExpenses;

  /// No description provided for @totalExpenses.
  ///
  /// In en, this message translates to:
  /// **'Total expenses'**
  String get totalExpenses;

  /// No description provided for @outstandingPayable.
  ///
  /// In en, this message translates to:
  /// **'Outstanding payable'**
  String get outstandingPayable;

  /// No description provided for @totalPaid.
  ///
  /// In en, this message translates to:
  /// **'Total paid'**
  String get totalPaid;

  /// No description provided for @expenseStatusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get expenseStatusDraft;

  /// No description provided for @expenseStatusSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Pending approval'**
  String get expenseStatusSubmitted;

  /// No description provided for @expenseStatusApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get expenseStatusApproved;

  /// No description provided for @expenseStatusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get expenseStatusRejected;

  /// No description provided for @expenseStatusPartiallyPaid.
  ///
  /// In en, this message translates to:
  /// **'Partially paid'**
  String get expenseStatusPartiallyPaid;

  /// No description provided for @expenseStatusPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get expenseStatusPaid;

  /// No description provided for @expenseStatusCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get expenseStatusCancelled;

  /// No description provided for @submitForApproval.
  ///
  /// In en, this message translates to:
  /// **'Submit for approval'**
  String get submitForApproval;

  /// No description provided for @approveExpense.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get approveExpense;

  /// No description provided for @rejectExpense.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get rejectExpense;

  /// No description provided for @cancelExpense.
  ///
  /// In en, this message translates to:
  /// **'Cancel expense'**
  String get cancelExpense;

  /// No description provided for @recurringExpenses.
  ///
  /// In en, this message translates to:
  /// **'Recurring expenses'**
  String get recurringExpenses;

  /// No description provided for @expenseReports.
  ///
  /// In en, this message translates to:
  /// **'Expense reports'**
  String get expenseReports;

  /// No description provided for @all.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get all;

  /// No description provided for @mapsKeyMissing.
  ///
  /// In en, this message translates to:
  /// **'Google Maps is not configured. Provide GOOGLE_MAPS_API_KEY at build time (Android: local.properties; iOS: Maps.xcconfig).'**
  String get mapsKeyMissing;

  /// No description provided for @financials.
  ///
  /// In en, this message translates to:
  /// **'Financials'**
  String get financials;

  /// No description provided for @financialOverview.
  ///
  /// In en, this message translates to:
  /// **'Financial overview'**
  String get financialOverview;

  /// No description provided for @generateStatement.
  ///
  /// In en, this message translates to:
  /// **'Generate statement'**
  String get generateStatement;

  /// No description provided for @statementPeriod.
  ///
  /// In en, this message translates to:
  /// **'Reporting period'**
  String get statementPeriod;

  /// No description provided for @preview.
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get preview;

  /// No description provided for @generate.
  ///
  /// In en, this message translates to:
  /// **'Generate'**
  String get generate;

  /// No description provided for @statementReference.
  ///
  /// In en, this message translates to:
  /// **'Statement reference'**
  String get statementReference;

  /// No description provided for @incomeRecognized.
  ///
  /// In en, this message translates to:
  /// **'Income recognized'**
  String get incomeRecognized;

  /// No description provided for @cashReceived.
  ///
  /// In en, this message translates to:
  /// **'Cash received'**
  String get cashReceived;

  /// No description provided for @expensesRecognized.
  ///
  /// In en, this message translates to:
  /// **'Expenses recognized'**
  String get expensesRecognized;

  /// No description provided for @cashPaid.
  ///
  /// In en, this message translates to:
  /// **'Cash paid'**
  String get cashPaid;

  /// No description provided for @outstandingReceivables.
  ///
  /// In en, this message translates to:
  /// **'Outstanding receivables'**
  String get outstandingReceivables;

  /// No description provided for @outstandingPayables.
  ///
  /// In en, this message translates to:
  /// **'Outstanding payables'**
  String get outstandingPayables;

  /// No description provided for @unappliedFunds.
  ///
  /// In en, this message translates to:
  /// **'Unapplied funds'**
  String get unappliedFunds;

  /// No description provided for @openingBalance.
  ///
  /// In en, this message translates to:
  /// **'Opening balance'**
  String get openingBalance;

  /// No description provided for @closingBalance.
  ///
  /// In en, this message translates to:
  /// **'Closing balance'**
  String get closingBalance;

  /// No description provided for @reconciliation.
  ///
  /// In en, this message translates to:
  /// **'Reconciliation'**
  String get reconciliation;

  /// No description provided for @balanced.
  ///
  /// In en, this message translates to:
  /// **'Balanced'**
  String get balanced;

  /// No description provided for @differences.
  ///
  /// In en, this message translates to:
  /// **'Differences'**
  String get differences;

  /// No description provided for @exportPdf.
  ///
  /// In en, this message translates to:
  /// **'Export PDF'**
  String get exportPdf;

  /// No description provided for @exportCsv.
  ///
  /// In en, this message translates to:
  /// **'Export CSV'**
  String get exportCsv;

  /// No description provided for @statementHistory.
  ///
  /// In en, this message translates to:
  /// **'Statement history'**
  String get statementHistory;

  /// No description provided for @transactions.
  ///
  /// In en, this message translates to:
  /// **'Transactions'**
  String get transactions;

  /// No description provided for @noStatements.
  ///
  /// In en, this message translates to:
  /// **'No statements yet.'**
  String get noStatements;

  /// No description provided for @failedToLoadStatements.
  ///
  /// In en, this message translates to:
  /// **'Failed to load statements'**
  String get failedToLoadStatements;

  /// No description provided for @currentMonth.
  ///
  /// In en, this message translates to:
  /// **'Current month'**
  String get currentMonth;

  /// No description provided for @previousMonth.
  ///
  /// In en, this message translates to:
  /// **'Previous month'**
  String get previousMonth;

  /// No description provided for @currentQuarter.
  ///
  /// In en, this message translates to:
  /// **'Current quarter'**
  String get currentQuarter;

  /// No description provided for @previousQuarter.
  ///
  /// In en, this message translates to:
  /// **'Previous quarter'**
  String get previousQuarter;

  /// No description provided for @currentYear.
  ///
  /// In en, this message translates to:
  /// **'Current year'**
  String get currentYear;

  /// No description provided for @previousYear.
  ///
  /// In en, this message translates to:
  /// **'Previous year'**
  String get previousYear;

  /// No description provided for @customRange.
  ///
  /// In en, this message translates to:
  /// **'Custom range'**
  String get customRange;

  /// No description provided for @portfolio.
  ///
  /// In en, this message translates to:
  /// **'Portfolio'**
  String get portfolio;

  /// No description provided for @providerPortfolioVideos.
  ///
  /// In en, this message translates to:
  /// **'Portfolio videos'**
  String get providerPortfolioVideos;

  /// No description provided for @providerPortfolioPlay.
  ///
  /// In en, this message translates to:
  /// **'Play video'**
  String get providerPortfolioPlay;

  /// No description provided for @allProperties.
  ///
  /// In en, this message translates to:
  /// **'All properties'**
  String get allProperties;

  /// No description provided for @viewTransactions.
  ///
  /// In en, this message translates to:
  /// **'View transactions'**
  String get viewTransactions;

  /// No description provided for @statementGenerated.
  ///
  /// In en, this message translates to:
  /// **'Statement generated'**
  String get statementGenerated;

  /// No description provided for @reissue.
  ///
  /// In en, this message translates to:
  /// **'Reissue'**
  String get reissue;

  /// No description provided for @totalRentInvoiced.
  ///
  /// In en, this message translates to:
  /// **'Rent invoiced'**
  String get totalRentInvoiced;

  /// No description provided for @totalRentReceived.
  ///
  /// In en, this message translates to:
  /// **'Rent received'**
  String get totalRentReceived;

  /// No description provided for @outstandingRent.
  ///
  /// In en, this message translates to:
  /// **'Outstanding rent'**
  String get outstandingRent;

  /// No description provided for @supplierPayments.
  ///
  /// In en, this message translates to:
  /// **'Supplier payments'**
  String get supplierPayments;

  /// No description provided for @topExpenseCategories.
  ///
  /// In en, this message translates to:
  /// **'Top expense categories'**
  String get topExpenseCategories;

  /// No description provided for @byProperty.
  ///
  /// In en, this message translates to:
  /// **'By property'**
  String get byProperty;

  /// No description provided for @noTransactions.
  ///
  /// In en, this message translates to:
  /// **'No transactions.'**
  String get noTransactions;

  /// No description provided for @period.
  ///
  /// In en, this message translates to:
  /// **'Period'**
  String get period;

  /// No description provided for @utilities.
  ///
  /// In en, this message translates to:
  /// **'Utilities'**
  String get utilities;

  /// No description provided for @utilitiesDashboard.
  ///
  /// In en, this message translates to:
  /// **'Property utilities'**
  String get utilitiesDashboard;

  /// No description provided for @addUtility.
  ///
  /// In en, this message translates to:
  /// **'Add utility'**
  String get addUtility;

  /// No description provided for @editUtility.
  ///
  /// In en, this message translates to:
  /// **'Edit utility'**
  String get editUtility;

  /// No description provided for @utilityType.
  ///
  /// In en, this message translates to:
  /// **'Utility type'**
  String get utilityType;

  /// No description provided for @responsibilityArrangement.
  ///
  /// In en, this message translates to:
  /// **'Payment responsibility'**
  String get responsibilityArrangement;

  /// No description provided for @effectiveStartDate.
  ///
  /// In en, this message translates to:
  /// **'Effective start'**
  String get effectiveStartDate;

  /// No description provided for @effectiveEndDate.
  ///
  /// In en, this message translates to:
  /// **'Effective end'**
  String get effectiveEndDate;

  /// No description provided for @utilityEnabled.
  ///
  /// In en, this message translates to:
  /// **'Enabled'**
  String get utilityEnabled;

  /// No description provided for @utilityNotes.
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get utilityNotes;

  /// No description provided for @noUtilities.
  ///
  /// In en, this message translates to:
  /// **'No utilities configured yet.'**
  String get noUtilities;

  /// No description provided for @failedToLoadUtilities.
  ///
  /// In en, this message translates to:
  /// **'Failed to load utilities'**
  String get failedToLoadUtilities;

  /// No description provided for @deactivate.
  ///
  /// In en, this message translates to:
  /// **'Deactivate'**
  String get deactivate;

  /// No description provided for @deactivateConfirm.
  ///
  /// In en, this message translates to:
  /// **'Deactivate this utility configuration?'**
  String get deactivateConfirm;

  /// No description provided for @arrangementLandlordIncluded.
  ///
  /// In en, this message translates to:
  /// **'Landlord pays — included in rent'**
  String get arrangementLandlordIncluded;

  /// No description provided for @arrangementLandlordRecharge.
  ///
  /// In en, this message translates to:
  /// **'Landlord pays — tenant charged separately'**
  String get arrangementLandlordRecharge;

  /// No description provided for @arrangementTenantDirect.
  ///
  /// In en, this message translates to:
  /// **'Tenant pays provider directly'**
  String get arrangementTenantDirect;

  /// No description provided for @arrangementSharedAllocated.
  ///
  /// In en, this message translates to:
  /// **'Shared — allocated by rule'**
  String get arrangementSharedAllocated;

  /// No description provided for @arrangementPropertySpecific.
  ///
  /// In en, this message translates to:
  /// **'Property-specific arrangement'**
  String get arrangementPropertySpecific;

  /// No description provided for @utilityIncludedInRent.
  ///
  /// In en, this message translates to:
  /// **'Included in rent'**
  String get utilityIncludedInRent;

  /// No description provided for @utilitySeparatelyCharged.
  ///
  /// In en, this message translates to:
  /// **'Charged separately to tenant'**
  String get utilitySeparatelyCharged;

  /// No description provided for @utilityLandlordPays.
  ///
  /// In en, this message translates to:
  /// **'Landlord pays provider'**
  String get utilityLandlordPays;

  /// No description provided for @utilityTenantPays.
  ///
  /// In en, this message translates to:
  /// **'Tenant pays provider'**
  String get utilityTenantPays;

  /// No description provided for @utilityShared.
  ///
  /// In en, this message translates to:
  /// **'Shared across units'**
  String get utilityShared;

  /// No description provided for @utilityStatusActive.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get utilityStatusActive;

  /// No description provided for @utilityStatusInactive.
  ///
  /// In en, this message translates to:
  /// **'Inactive'**
  String get utilityStatusInactive;

  /// No description provided for @unitOverride.
  ///
  /// In en, this message translates to:
  /// **'Unit override'**
  String get unitOverride;

  /// No description provided for @propertyLevel.
  ///
  /// In en, this message translates to:
  /// **'Property'**
  String get propertyLevel;

  /// No description provided for @providers.
  ///
  /// In en, this message translates to:
  /// **'Providers'**
  String get providers;

  /// No description provided for @providerDirectory.
  ///
  /// In en, this message translates to:
  /// **'Provider directory'**
  String get providerDirectory;

  /// No description provided for @addProvider.
  ///
  /// In en, this message translates to:
  /// **'Add provider'**
  String get addProvider;

  /// No description provided for @providerCode.
  ///
  /// In en, this message translates to:
  /// **'Provider code'**
  String get providerCode;

  /// No description provided for @providerName.
  ///
  /// In en, this message translates to:
  /// **'Full name or business name'**
  String get providerName;

  /// No description provided for @providerPhone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get providerPhone;

  /// No description provided for @noProviders.
  ///
  /// In en, this message translates to:
  /// **'No providers yet.'**
  String get noProviders;

  /// No description provided for @providerAccounts.
  ///
  /// In en, this message translates to:
  /// **'Provider accounts'**
  String get providerAccounts;

  /// No description provided for @addAccount.
  ///
  /// In en, this message translates to:
  /// **'Add account'**
  String get addAccount;

  /// No description provided for @accountHolder.
  ///
  /// In en, this message translates to:
  /// **'Account holder'**
  String get accountHolder;

  /// No description provided for @reveal.
  ///
  /// In en, this message translates to:
  /// **'Reveal'**
  String get reveal;

  /// No description provided for @noAccounts.
  ///
  /// In en, this message translates to:
  /// **'No accounts yet.'**
  String get noAccounts;

  /// No description provided for @tariffs.
  ///
  /// In en, this message translates to:
  /// **'Tariffs'**
  String get tariffs;

  /// No description provided for @addTariff.
  ///
  /// In en, this message translates to:
  /// **'Add tariff'**
  String get addTariff;

  /// No description provided for @tariffName.
  ///
  /// In en, this message translates to:
  /// **'Tariff name'**
  String get tariffName;

  /// No description provided for @fixedCharge.
  ///
  /// In en, this message translates to:
  /// **'Fixed charge'**
  String get fixedCharge;

  /// No description provided for @ratePerUnit.
  ///
  /// In en, this message translates to:
  /// **'Rate per unit'**
  String get ratePerUnit;

  /// No description provided for @unitOfMeasure.
  ///
  /// In en, this message translates to:
  /// **'Unit of measure'**
  String get unitOfMeasure;

  /// No description provided for @noTariffs.
  ///
  /// In en, this message translates to:
  /// **'No tariffs yet.'**
  String get noTariffs;

  /// No description provided for @propertyMeters.
  ///
  /// In en, this message translates to:
  /// **'Property meters'**
  String get propertyMeters;

  /// No description provided for @addMeter.
  ///
  /// In en, this message translates to:
  /// **'Add meter'**
  String get addMeter;

  /// No description provided for @meterReference.
  ///
  /// In en, this message translates to:
  /// **'Meter reference'**
  String get meterReference;

  /// No description provided for @meterNumber.
  ///
  /// In en, this message translates to:
  /// **'Meter number'**
  String get meterNumber;

  /// No description provided for @activate.
  ///
  /// In en, this message translates to:
  /// **'Activate'**
  String get activate;

  /// No description provided for @retire.
  ///
  /// In en, this message translates to:
  /// **'Retire'**
  String get retire;

  /// No description provided for @noMeters.
  ///
  /// In en, this message translates to:
  /// **'No meters yet.'**
  String get noMeters;

  /// No description provided for @groups.
  ///
  /// In en, this message translates to:
  /// **'Shared meter groups'**
  String get groups;

  /// No description provided for @addGroup.
  ///
  /// In en, this message translates to:
  /// **'Add group'**
  String get addGroup;

  /// No description provided for @groupName.
  ///
  /// In en, this message translates to:
  /// **'Group name'**
  String get groupName;

  /// No description provided for @addUnit.
  ///
  /// In en, this message translates to:
  /// **'Add unit'**
  String get addUnit;

  /// No description provided for @noGroups.
  ///
  /// In en, this message translates to:
  /// **'No groups yet.'**
  String get noGroups;

  /// No description provided for @meterReadings.
  ///
  /// In en, this message translates to:
  /// **'Meter Readings'**
  String get meterReadings;

  /// No description provided for @addReading.
  ///
  /// In en, this message translates to:
  /// **'Add Reading'**
  String get addReading;

  /// No description provided for @noReadings.
  ///
  /// In en, this message translates to:
  /// **'No readings yet'**
  String get noReadings;

  /// No description provided for @consumption.
  ///
  /// In en, this message translates to:
  /// **'Consumption'**
  String get consumption;

  /// No description provided for @needsReview.
  ///
  /// In en, this message translates to:
  /// **'Needs review'**
  String get needsReview;

  /// No description provided for @anomalies.
  ///
  /// In en, this message translates to:
  /// **'Anomalies'**
  String get anomalies;

  /// No description provided for @noAnomalies.
  ///
  /// In en, this message translates to:
  /// **'No anomalies'**
  String get noAnomalies;

  /// No description provided for @verify.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get verify;

  /// No description provided for @correct.
  ///
  /// In en, this message translates to:
  /// **'Correct'**
  String get correct;

  /// No description provided for @correctionReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get correctionReason;

  /// No description provided for @readingValue.
  ///
  /// In en, this message translates to:
  /// **'Reading value'**
  String get readingValue;

  /// No description provided for @classification.
  ///
  /// In en, this message translates to:
  /// **'Classification'**
  String get classification;

  /// No description provided for @estimateReason.
  ///
  /// In en, this message translates to:
  /// **'Estimate reason'**
  String get estimateReason;

  /// No description provided for @markResolved.
  ///
  /// In en, this message translates to:
  /// **'Resolve'**
  String get markResolved;

  /// No description provided for @activeContext.
  ///
  /// In en, this message translates to:
  /// **'Active context'**
  String get activeContext;

  /// No description provided for @switchContext.
  ///
  /// In en, this message translates to:
  /// **'Switch context'**
  String get switchContext;

  /// No description provided for @landlordContext.
  ///
  /// In en, this message translates to:
  /// **'Landlord'**
  String get landlordContext;

  /// No description provided for @houseSeekerContext.
  ///
  /// In en, this message translates to:
  /// **'House seeker'**
  String get houseSeekerContext;

  /// No description provided for @providerContext.
  ///
  /// In en, this message translates to:
  /// **'Service provider'**
  String get providerContext;

  /// No description provided for @registrationAccountTypeLabel.
  ///
  /// In en, this message translates to:
  /// **'How will you use GetKeja?'**
  String get registrationAccountTypeLabel;

  /// No description provided for @registrationAccountTypeHelper.
  ///
  /// In en, this message translates to:
  /// **'Choose your starting experience. You can configure provider categories after signup.'**
  String get registrationAccountTypeHelper;

  /// No description provided for @agentContext.
  ///
  /// In en, this message translates to:
  /// **'Agent'**
  String get agentContext;

  /// No description provided for @caretakerContext.
  ///
  /// In en, this message translates to:
  /// **'Caretaker'**
  String get caretakerContext;

  /// No description provided for @organizationContext.
  ///
  /// In en, this message translates to:
  /// **'Organization'**
  String get organizationContext;

  /// No description provided for @pending.
  ///
  /// In en, this message translates to:
  /// **'pending'**
  String get pending;

  /// No description provided for @agentDashboard.
  ///
  /// In en, this message translates to:
  /// **'Agent Dashboard'**
  String get agentDashboard;

  /// No description provided for @caretakerDashboard.
  ///
  /// In en, this message translates to:
  /// **'Caretaker Dashboard'**
  String get caretakerDashboard;

  /// No description provided for @authorizedListings.
  ///
  /// In en, this message translates to:
  /// **'Authorized Listings'**
  String get authorizedListings;

  /// No description provided for @publishedListings.
  ///
  /// In en, this message translates to:
  /// **'Published'**
  String get publishedListings;

  /// No description provided for @newEnquiries.
  ///
  /// In en, this message translates to:
  /// **'New Enquiries'**
  String get newEnquiries;

  /// No description provided for @pendingViewings.
  ///
  /// In en, this message translates to:
  /// **'Pending Viewings'**
  String get pendingViewings;

  /// No description provided for @awaitingApplications.
  ///
  /// In en, this message translates to:
  /// **'Awaiting Applications'**
  String get awaitingApplications;

  /// No description provided for @assignedProperties.
  ///
  /// In en, this message translates to:
  /// **'Assigned Properties'**
  String get assignedProperties;

  /// No description provided for @openMaintenance.
  ///
  /// In en, this message translates to:
  /// **'Open Maintenance'**
  String get openMaintenance;

  /// No description provided for @completedWork.
  ///
  /// In en, this message translates to:
  /// **'Completed Work'**
  String get completedWork;

  /// No description provided for @readingsPending.
  ///
  /// In en, this message translates to:
  /// **'Readings Pending'**
  String get readingsPending;

  /// No description provided for @empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet'**
  String get empty;

  /// No description provided for @failedToLoad.
  ///
  /// In en, this message translates to:
  /// **'Failed to load'**
  String get failedToLoad;

  /// No description provided for @listingScope.
  ///
  /// In en, this message translates to:
  /// **'Listing scope'**
  String get listingScope;

  /// No description provided for @scopeProperty.
  ///
  /// In en, this message translates to:
  /// **'Entire property'**
  String get scopeProperty;

  /// No description provided for @scopeUnit.
  ///
  /// In en, this message translates to:
  /// **'Individual unit'**
  String get scopeUnit;

  /// No description provided for @scopeRoom.
  ///
  /// In en, this message translates to:
  /// **'Student room'**
  String get scopeRoom;

  /// No description provided for @scopeBed.
  ///
  /// In en, this message translates to:
  /// **'Student bed'**
  String get scopeBed;

  /// No description provided for @newListing.
  ///
  /// In en, this message translates to:
  /// **'New listing'**
  String get newListing;

  /// No description provided for @editListing.
  ///
  /// In en, this message translates to:
  /// **'Edit listing'**
  String get editListing;

  /// No description provided for @listings.
  ///
  /// In en, this message translates to:
  /// **'Listings'**
  String get listings;

  /// No description provided for @selectProperty.
  ///
  /// In en, this message translates to:
  /// **'Select property'**
  String get selectProperty;

  /// No description provided for @propertyLabel.
  ///
  /// In en, this message translates to:
  /// **'Property'**
  String get propertyLabel;

  /// No description provided for @classificationLabel.
  ///
  /// In en, this message translates to:
  /// **'Classification'**
  String get classificationLabel;

  /// No description provided for @selectUnit.
  ///
  /// In en, this message translates to:
  /// **'Select unit'**
  String get selectUnit;

  /// No description provided for @unitLabel.
  ///
  /// In en, this message translates to:
  /// **'Unit'**
  String get unitLabel;

  /// No description provided for @selectRoom.
  ///
  /// In en, this message translates to:
  /// **'Select room'**
  String get selectRoom;

  /// No description provided for @roomLabel.
  ///
  /// In en, this message translates to:
  /// **'Room'**
  String get roomLabel;

  /// No description provided for @selectBed.
  ///
  /// In en, this message translates to:
  /// **'Select bed'**
  String get selectBed;

  /// No description provided for @bedLabel.
  ///
  /// In en, this message translates to:
  /// **'Bed'**
  String get bedLabel;

  /// No description provided for @listingTitle.
  ///
  /// In en, this message translates to:
  /// **'Listing title'**
  String get listingTitle;

  /// No description provided for @listingTitleHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Spacious 2-bedroom in Kilimani'**
  String get listingTitleHint;

  /// No description provided for @monthlyRentKes.
  ///
  /// In en, this message translates to:
  /// **'Monthly rent (KES)'**
  String get monthlyRentKes;

  /// No description provided for @rentHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 35000'**
  String get rentHint;

  /// No description provided for @depositKes.
  ///
  /// In en, this message translates to:
  /// **'Deposit (KES)'**
  String get depositKes;

  /// No description provided for @depositHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 70000'**
  String get depositHint;

  /// No description provided for @descriptionHint.
  ///
  /// In en, this message translates to:
  /// **'Describe the space (optional)'**
  String get descriptionHint;

  /// No description provided for @createAsDraft.
  ///
  /// In en, this message translates to:
  /// **'Create as draft'**
  String get createAsDraft;

  /// No description provided for @publishListing.
  ///
  /// In en, this message translates to:
  /// **'Publish listing'**
  String get publishListing;

  /// No description provided for @saveChanges.
  ///
  /// In en, this message translates to:
  /// **'Save changes'**
  String get saveChanges;

  /// No description provided for @backToListings.
  ///
  /// In en, this message translates to:
  /// **'Back to listings'**
  String get backToListings;

  /// No description provided for @listingCreatedDraft.
  ///
  /// In en, this message translates to:
  /// **'Listing created as draft.'**
  String get listingCreatedDraft;

  /// No description provided for @loadingInventory.
  ///
  /// In en, this message translates to:
  /// **'Loading inventory...'**
  String get loadingInventory;

  /// No description provided for @noVacantUnits.
  ///
  /// In en, this message translates to:
  /// **'No vacant units available to advertise.'**
  String get noVacantUnits;

  /// No description provided for @noAvailableRooms.
  ///
  /// In en, this message translates to:
  /// **'No available rooms to advertise.'**
  String get noAvailableRooms;

  /// No description provided for @noAvailableBeds.
  ///
  /// In en, this message translates to:
  /// **'No available beds to advertise.'**
  String get noAvailableBeds;

  /// No description provided for @advertiseEntireProperty.
  ///
  /// In en, this message translates to:
  /// **'Advertise the entire property.'**
  String get advertiseEntireProperty;

  /// No description provided for @selectUnitValidation.
  ///
  /// In en, this message translates to:
  /// **'Select a unit'**
  String get selectUnitValidation;

  /// No description provided for @selectRoomValidation.
  ///
  /// In en, this message translates to:
  /// **'Select a room'**
  String get selectRoomValidation;

  /// No description provided for @selectBedValidation.
  ///
  /// In en, this message translates to:
  /// **'Select a bed'**
  String get selectBedValidation;

  /// No description provided for @titleRequired.
  ///
  /// In en, this message translates to:
  /// **'Title is required'**
  String get titleRequired;

  /// No description provided for @rentRequired.
  ///
  /// In en, this message translates to:
  /// **'Rent is required'**
  String get rentRequired;

  /// No description provided for @deletedInventoryWarning.
  ///
  /// In en, this message translates to:
  /// **'The previously selected inventory is no longer available. Choose another or switch scope.'**
  String get deletedInventoryWarning;

  /// No description provided for @publishRejectedFallback.
  ///
  /// In en, this message translates to:
  /// **'Listing could not be published. Review the inventory and retry.'**
  String get publishRejectedFallback;

  /// No description provided for @listingStatusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get listingStatusDraft;

  /// No description provided for @listingStatusPendingReview.
  ///
  /// In en, this message translates to:
  /// **'Pending review'**
  String get listingStatusPendingReview;

  /// No description provided for @listingStatusPublished.
  ///
  /// In en, this message translates to:
  /// **'Published'**
  String get listingStatusPublished;

  /// No description provided for @listingStatusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get listingStatusRejected;

  /// No description provided for @listingStatusPaused.
  ///
  /// In en, this message translates to:
  /// **'Paused'**
  String get listingStatusPaused;

  /// No description provided for @listingStatusWithdrawn.
  ///
  /// In en, this message translates to:
  /// **'Withdrawn'**
  String get listingStatusWithdrawn;

  /// No description provided for @listingStatusArchived.
  ///
  /// In en, this message translates to:
  /// **'Archived'**
  String get listingStatusArchived;

  /// No description provided for @submitForReview.
  ///
  /// In en, this message translates to:
  /// **'Submit for review'**
  String get submitForReview;

  /// No description provided for @unpublish.
  ///
  /// In en, this message translates to:
  /// **'Unpublish'**
  String get unpublish;

  /// No description provided for @resume.
  ///
  /// In en, this message translates to:
  /// **'Resume'**
  String get resume;

  /// No description provided for @deleteListing.
  ///
  /// In en, this message translates to:
  /// **'Delete listing'**
  String get deleteListing;

  /// No description provided for @deleteListingConfirm.
  ///
  /// In en, this message translates to:
  /// **'Delete this listing? This cannot be undone.'**
  String get deleteListingConfirm;

  /// No description provided for @pendingReviewNotice.
  ///
  /// In en, this message translates to:
  /// **'This listing is pending moderator review.'**
  String get pendingReviewNotice;

  /// No description provided for @rejectedListingNotice.
  ///
  /// In en, this message translates to:
  /// **'This listing was rejected. Review the feedback, make corrections and resubmit.'**
  String get rejectedListingNotice;

  /// No description provided for @noListingsYet.
  ///
  /// In en, this message translates to:
  /// **'No listings yet'**
  String get noListingsYet;

  /// No description provided for @publishListingCta.
  ///
  /// In en, this message translates to:
  /// **'Publish a listing to advertise a unit to prospective renters.'**
  String get publishListingCta;

  /// No description provided for @rentNotSet.
  ///
  /// In en, this message translates to:
  /// **'Rent not set'**
  String get rentNotSet;

  /// No description provided for @perMonthKes.
  ///
  /// In en, this message translates to:
  /// **'KES {amount}/mo'**
  String perMonthKes(String amount);

  /// No description provided for @advertisedPricing.
  ///
  /// In en, this message translates to:
  /// **'Advertised pricing'**
  String get advertisedPricing;

  /// No description provided for @pricingRent.
  ///
  /// In en, this message translates to:
  /// **'Rent'**
  String get pricingRent;

  /// No description provided for @pricingSale.
  ///
  /// In en, this message translates to:
  /// **'Sale'**
  String get pricingSale;

  /// No description provided for @negotiable.
  ///
  /// In en, this message translates to:
  /// **'Negotiable'**
  String get negotiable;

  /// No description provided for @addressLabel.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get addressLabel;

  /// No description provided for @mapLabel.
  ///
  /// In en, this message translates to:
  /// **'Map'**
  String get mapLabel;

  /// No description provided for @pricingTitle.
  ///
  /// In en, this message translates to:
  /// **'Pricing'**
  String get pricingTitle;

  /// No description provided for @advertisedAmount.
  ///
  /// In en, this message translates to:
  /// **'Advertised amount'**
  String get advertisedAmount;

  /// No description provided for @pricingBasis.
  ///
  /// In en, this message translates to:
  /// **'Pricing basis'**
  String get pricingBasis;

  /// No description provided for @frequency.
  ///
  /// In en, this message translates to:
  /// **'Frequency'**
  String get frequency;

  /// No description provided for @pricingConfigureTitle.
  ///
  /// In en, this message translates to:
  /// **'Advertised price (optional)'**
  String get pricingConfigureTitle;

  /// No description provided for @pricingConfigureSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Set a structured advertised price for this listing.'**
  String get pricingConfigureSubtitle;

  /// No description provided for @pricingIntentLabel.
  ///
  /// In en, this message translates to:
  /// **'Listing intent'**
  String get pricingIntentLabel;

  /// No description provided for @pricingRemoveLabel.
  ///
  /// In en, this message translates to:
  /// **'Remove advertised price'**
  String get pricingRemoveLabel;

  /// No description provided for @pricingSavedNote.
  ///
  /// In en, this message translates to:
  /// **'Advertised price saved.'**
  String get pricingSavedNote;

  /// No description provided for @pricingPartialNote.
  ///
  /// In en, this message translates to:
  /// **'Listing saved, but the advertised price could not be set. You can add it later.'**
  String get pricingPartialNote;

  /// No description provided for @pricingLoadFailedNote.
  ///
  /// In en, this message translates to:
  /// **'Could not load the existing advertised price.'**
  String get pricingLoadFailedNote;

  /// No description provided for @pricingUnitNoInventoryNote.
  ///
  /// In en, this message translates to:
  /// **'This unit is not linked to inventory, so no structured price was set.'**
  String get pricingUnitNoInventoryNote;

  /// No description provided for @pricingValidationFailed.
  ///
  /// In en, this message translates to:
  /// **'Check the advertised price fields.'**
  String get pricingValidationFailed;

  /// No description provided for @pricingSaveFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not save the advertised price.'**
  String get pricingSaveFailed;

  /// No description provided for @securityDepositOptional.
  ///
  /// In en, this message translates to:
  /// **'Security deposit (optional)'**
  String get securityDepositOptional;

  /// No description provided for @propertyInventory.
  ///
  /// In en, this message translates to:
  /// **'Property inventory'**
  String get propertyInventory;

  /// No description provided for @inventoryTitle.
  ///
  /// In en, this message translates to:
  /// **'Inventory'**
  String get inventoryTitle;

  /// No description provided for @statTotal.
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get statTotal;

  /// No description provided for @statActive.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get statActive;

  /// No description provided for @statSections.
  ///
  /// In en, this message translates to:
  /// **'Sections'**
  String get statSections;

  /// No description provided for @byCategory.
  ///
  /// In en, this message translates to:
  /// **'By category'**
  String get byCategory;

  /// No description provided for @unitLabelHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Apt 1A, Shop G02'**
  String get unitLabelHint;

  /// No description provided for @categoryLabel.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get categoryLabel;

  /// No description provided for @addingUnit.
  ///
  /// In en, this message translates to:
  /// **'Adding…'**
  String get addingUnit;

  /// No description provided for @unitsLabel.
  ///
  /// In en, this message translates to:
  /// **'Units'**
  String get unitsLabel;

  /// No description provided for @noInventoryUnits.
  ///
  /// In en, this message translates to:
  /// **'No inventory units yet. Add one above.'**
  String get noInventoryUnits;

  /// No description provided for @couldNotLoadInventory.
  ///
  /// In en, this message translates to:
  /// **'Could not load inventory: {error}'**
  String couldNotLoadInventory(String error);

  /// No description provided for @next.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get next;

  /// No description provided for @back.
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get back;

  /// No description provided for @delete.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get delete;

  /// No description provided for @upload.
  ///
  /// In en, this message translates to:
  /// **'Upload'**
  String get upload;

  /// No description provided for @add.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get add;

  /// No description provided for @notSet.
  ///
  /// In en, this message translates to:
  /// **'Not set'**
  String get notSet;

  /// No description provided for @none.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get none;

  /// No description provided for @refresh.
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get refresh;

  /// No description provided for @dismissError.
  ///
  /// In en, this message translates to:
  /// **'Dismiss error'**
  String get dismissError;

  /// No description provided for @coordinate.
  ///
  /// In en, this message translates to:
  /// **'Coordinate'**
  String get coordinate;

  /// No description provided for @visitor.
  ///
  /// In en, this message translates to:
  /// **'Visitor'**
  String get visitor;

  /// No description provided for @seeker.
  ///
  /// In en, this message translates to:
  /// **'Seeker'**
  String get seeker;

  /// No description provided for @assignedViewings.
  ///
  /// In en, this message translates to:
  /// **'Assigned Viewings'**
  String get assignedViewings;

  /// No description provided for @assignedEnquiries.
  ///
  /// In en, this message translates to:
  /// **'Assigned Enquiries'**
  String get assignedEnquiries;

  /// No description provided for @noAssignedViewings.
  ///
  /// In en, this message translates to:
  /// **'No assigned viewings'**
  String get noAssignedViewings;

  /// No description provided for @noAssignedEnquiries.
  ///
  /// In en, this message translates to:
  /// **'No assigned enquiries'**
  String get noAssignedEnquiries;

  /// No description provided for @maxImages.
  ///
  /// In en, this message translates to:
  /// **'A property can have at most 30 images'**
  String get maxImages;

  /// No description provided for @uploadFailed.
  ///
  /// In en, this message translates to:
  /// **'Upload failed: {error}'**
  String uploadFailed(String error);

  /// No description provided for @setCoverFailed.
  ///
  /// In en, this message translates to:
  /// **'Failed to set cover: {error}'**
  String setCoverFailed(String error);

  /// No description provided for @reorderFailed.
  ///
  /// In en, this message translates to:
  /// **'Reorder failed: {error}'**
  String reorderFailed(String error);

  /// No description provided for @deleteMediaTitle.
  ///
  /// In en, this message translates to:
  /// **'Delete media?'**
  String get deleteMediaTitle;

  /// No description provided for @deleteMediaConfirm.
  ///
  /// In en, this message translates to:
  /// **'This cannot be undone.'**
  String get deleteMediaConfirm;

  /// No description provided for @deleteFailed.
  ///
  /// In en, this message translates to:
  /// **'Delete failed: {error}'**
  String deleteFailed(String error);

  /// No description provided for @propertyMedia.
  ///
  /// In en, this message translates to:
  /// **'Property media'**
  String get propertyMedia;

  /// No description provided for @addMoreImages.
  ///
  /// In en, this message translates to:
  /// **'Add more images'**
  String get addMoreImages;

  /// No description provided for @addVideo.
  ///
  /// In en, this message translates to:
  /// **'Add video'**
  String get addVideo;

  /// No description provided for @noMediaYet.
  ///
  /// In en, this message translates to:
  /// **'No media yet.'**
  String get noMediaYet;

  /// No description provided for @siteVisitNotFound.
  ///
  /// In en, this message translates to:
  /// **'Site visit not found'**
  String get siteVisitNotFound;

  /// No description provided for @dateTime.
  ///
  /// In en, this message translates to:
  /// **'Date and time'**
  String get dateTime;

  /// No description provided for @duration.
  ///
  /// In en, this message translates to:
  /// **'Duration'**
  String get duration;

  /// No description provided for @contactPhone.
  ///
  /// In en, this message translates to:
  /// **'Contact phone'**
  String get contactPhone;

  /// No description provided for @emailLabel.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get emailLabel;

  /// No description provided for @decline.
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get decline;

  /// No description provided for @reschedule.
  ///
  /// In en, this message translates to:
  /// **'Reschedule'**
  String get reschedule;

  /// No description provided for @cancelVisit.
  ///
  /// In en, this message translates to:
  /// **'Cancel visit'**
  String get cancelVisit;

  /// No description provided for @confirmVisitTitle.
  ///
  /// In en, this message translates to:
  /// **'Confirm visit?'**
  String get confirmVisitTitle;

  /// No description provided for @confirmVisitBody.
  ///
  /// In en, this message translates to:
  /// **'Mark this site visit as confirmed.'**
  String get confirmVisitBody;

  /// No description provided for @declineVisitTitle.
  ///
  /// In en, this message translates to:
  /// **'Decline visit?'**
  String get declineVisitTitle;

  /// No description provided for @declineVisitBody.
  ///
  /// In en, this message translates to:
  /// **'Decline this site visit request.'**
  String get declineVisitBody;

  /// No description provided for @cancelVisitTitle.
  ///
  /// In en, this message translates to:
  /// **'Cancel visit?'**
  String get cancelVisitTitle;

  /// No description provided for @cancelVisitBody.
  ///
  /// In en, this message translates to:
  /// **'Cancel this site visit.'**
  String get cancelVisitBody;

  /// No description provided for @newProperty.
  ///
  /// In en, this message translates to:
  /// **'New property'**
  String get newProperty;

  /// No description provided for @editProperty.
  ///
  /// In en, this message translates to:
  /// **'Edit property'**
  String get editProperty;

  /// No description provided for @propertyTitle.
  ///
  /// In en, this message translates to:
  /// **'Property title'**
  String get propertyTitle;

  /// No description provided for @propertyTitleHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Kilimani Heights'**
  String get propertyTitleHint;

  /// No description provided for @streetAddress.
  ///
  /// In en, this message translates to:
  /// **'Street address'**
  String get streetAddress;

  /// No description provided for @streetAddressHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Ngong Road'**
  String get streetAddressHint;

  /// No description provided for @cityLabel.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get cityLabel;

  /// No description provided for @cityHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Nairobi'**
  String get cityHint;

  /// No description provided for @countyLabel.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get countyLabel;

  /// No description provided for @countyHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Nairobi'**
  String get countyHint;

  /// No description provided for @totalUnitsLabel.
  ///
  /// In en, this message translates to:
  /// **'Total units'**
  String get totalUnitsLabel;

  /// No description provided for @totalUnitsHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 10'**
  String get totalUnitsHint;

  /// No description provided for @hostelName.
  ///
  /// In en, this message translates to:
  /// **'Hostel / residence name (optional)'**
  String get hostelName;

  /// No description provided for @institution.
  ///
  /// In en, this message translates to:
  /// **'Institution'**
  String get institution;

  /// No description provided for @campus.
  ///
  /// In en, this message translates to:
  /// **'Campus (optional)'**
  String get campus;

  /// No description provided for @distanceToCampus.
  ///
  /// In en, this message translates to:
  /// **'Distance to campus (optional)'**
  String get distanceToCampus;

  /// No description provided for @nearbyTransport.
  ///
  /// In en, this message translates to:
  /// **'Nearby public transport (optional)'**
  String get nearbyTransport;

  /// No description provided for @nearbyLandmarks.
  ///
  /// In en, this message translates to:
  /// **'Nearby landmarks (optional)'**
  String get nearbyLandmarks;

  /// No description provided for @accommodationName.
  ///
  /// In en, this message translates to:
  /// **'Accommodation name (optional)'**
  String get accommodationName;

  /// No description provided for @buildingBlock.
  ///
  /// In en, this message translates to:
  /// **'Building / block name (optional)'**
  String get buildingBlock;

  /// No description provided for @propertySize.
  ///
  /// In en, this message translates to:
  /// **'Property size (optional)'**
  String get propertySize;

  /// No description provided for @plotSize.
  ///
  /// In en, this message translates to:
  /// **'Plot size (optional)'**
  String get plotSize;

  /// No description provided for @amenitiesLoading.
  ///
  /// In en, this message translates to:
  /// **'Amenity options are loading…'**
  String get amenitiesLoading;

  /// No description provided for @waterBilling.
  ///
  /// In en, this message translates to:
  /// **'Water billing arrangement (optional)'**
  String get waterBilling;

  /// No description provided for @electricityBilling.
  ///
  /// In en, this message translates to:
  /// **'Electricity billing arrangement (optional)'**
  String get electricityBilling;

  /// No description provided for @internetArrangement.
  ///
  /// In en, this message translates to:
  /// **'Internet arrangement (optional)'**
  String get internetArrangement;

  /// No description provided for @serviceCharge.
  ///
  /// In en, this message translates to:
  /// **'Service charge (optional)'**
  String get serviceCharge;

  /// No description provided for @otherCharges.
  ///
  /// In en, this message translates to:
  /// **'Other recurring charges (optional)'**
  String get otherCharges;

  /// No description provided for @visitorPolicy.
  ///
  /// In en, this message translates to:
  /// **'Visitor policy (optional)'**
  String get visitorPolicy;

  /// No description provided for @noiseRestrictions.
  ///
  /// In en, this message translates to:
  /// **'Noise restrictions (optional)'**
  String get noiseRestrictions;

  /// No description provided for @occupancyLimit.
  ///
  /// In en, this message translates to:
  /// **'Occupancy limit (optional)'**
  String get occupancyLimit;

  /// No description provided for @otherRules.
  ///
  /// In en, this message translates to:
  /// **'Other rules (optional)'**
  String get otherRules;

  /// No description provided for @advertisedPrice.
  ///
  /// In en, this message translates to:
  /// **'Advertised price'**
  String get advertisedPrice;

  /// No description provided for @priceHint45000.
  ///
  /// In en, this message translates to:
  /// **'e.g. 45000'**
  String get priceHint45000;

  /// No description provided for @commercialNotice.
  ///
  /// In en, this message translates to:
  /// **'Space details apply to commercial properties only.'**
  String get commercialNotice;

  /// No description provided for @totalFloorArea.
  ///
  /// In en, this message translates to:
  /// **'Total floor area'**
  String get totalFloorArea;

  /// No description provided for @openPlanArea.
  ///
  /// In en, this message translates to:
  /// **'Open-plan area'**
  String get openPlanArea;

  /// No description provided for @displayArea.
  ///
  /// In en, this message translates to:
  /// **'Display area'**
  String get displayArea;

  /// No description provided for @ceilingHeight.
  ///
  /// In en, this message translates to:
  /// **'Ceiling height (m)'**
  String get ceilingHeight;

  /// No description provided for @internalLayout.
  ///
  /// In en, this message translates to:
  /// **'Internal layout description (optional)'**
  String get internalLayout;

  /// No description provided for @facilitiesLoading.
  ///
  /// In en, this message translates to:
  /// **'Facility options are loading…'**
  String get facilitiesLoading;

  /// No description provided for @businessRestrictions.
  ///
  /// In en, this message translates to:
  /// **'Business activity restrictions (optional)'**
  String get businessRestrictions;

  /// No description provided for @businessDistrict.
  ///
  /// In en, this message translates to:
  /// **'Business district / zone (optional)'**
  String get businessDistrict;

  /// No description provided for @businessLandmarks.
  ///
  /// In en, this message translates to:
  /// **'Nearby business landmarks (optional)'**
  String get businessLandmarks;

  /// No description provided for @zoning.
  ///
  /// In en, this message translates to:
  /// **'Zoning / land-use designation (optional)'**
  String get zoning;

  /// No description provided for @priceHint1200000.
  ///
  /// In en, this message translates to:
  /// **'e.g. 1200000'**
  String get priceHint1200000;

  /// No description provided for @studentNotice.
  ///
  /// In en, this message translates to:
  /// **'Room configuration applies to student accommodation only.'**
  String get studentNotice;

  /// No description provided for @addRoom.
  ///
  /// In en, this message translates to:
  /// **'Add room'**
  String get addRoom;

  /// No description provided for @roomNumber.
  ///
  /// In en, this message translates to:
  /// **'Room number (optional)'**
  String get roomNumber;

  /// No description provided for @block.
  ///
  /// In en, this message translates to:
  /// **'Block (optional)'**
  String get block;

  /// No description provided for @roomSize.
  ///
  /// In en, this message translates to:
  /// **'Room size (optional)'**
  String get roomSize;

  /// No description provided for @floor.
  ///
  /// In en, this message translates to:
  /// **'Floor (optional)'**
  String get floor;

  /// No description provided for @pricePerUnit.
  ///
  /// In en, this message translates to:
  /// **'Price (per the selected unit)'**
  String get pricePerUnit;

  /// No description provided for @curfew.
  ///
  /// In en, this message translates to:
  /// **'Curfew arrangements (optional)'**
  String get curfew;

  /// No description provided for @quietHours.
  ///
  /// In en, this message translates to:
  /// **'Quiet hours (optional)'**
  String get quietHours;

  /// No description provided for @sharedFacilityRules.
  ///
  /// In en, this message translates to:
  /// **'Shared-facility rules (optional)'**
  String get sharedFacilityRules;

  /// No description provided for @cleaningArrangements.
  ///
  /// In en, this message translates to:
  /// **'Cleaning arrangements (optional)'**
  String get cleaningArrangements;

  /// No description provided for @laundryArrangements.
  ///
  /// In en, this message translates to:
  /// **'Laundry arrangements (optional)'**
  String get laundryArrangements;

  /// No description provided for @mealArrangements.
  ///
  /// In en, this message translates to:
  /// **'Meal arrangements (optional)'**
  String get mealArrangements;

  /// No description provided for @internetArrangements.
  ///
  /// In en, this message translates to:
  /// **'Internet arrangements (optional)'**
  String get internetArrangements;

  /// No description provided for @securityArrangements.
  ///
  /// In en, this message translates to:
  /// **'Security arrangements (optional)'**
  String get securityArrangements;

  /// No description provided for @additionalInstructions.
  ///
  /// In en, this message translates to:
  /// **'Additional instructions (optional)'**
  String get additionalInstructions;

  /// No description provided for @priceHint12000.
  ///
  /// In en, this message translates to:
  /// **'e.g. 12000'**
  String get priceHint12000;

  /// No description provided for @shortStayNotice.
  ///
  /// In en, this message translates to:
  /// **'Accommodation details apply to short-stay properties only.'**
  String get shortStayNotice;

  /// No description provided for @floorBuilding.
  ///
  /// In en, this message translates to:
  /// **'Floor / building (optional)'**
  String get floorBuilding;

  /// No description provided for @checkInTime.
  ///
  /// In en, this message translates to:
  /// **'Check-in time'**
  String get checkInTime;

  /// No description provided for @checkOutTime.
  ///
  /// In en, this message translates to:
  /// **'Check-out time'**
  String get checkOutTime;

  /// No description provided for @checkInHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 14:00'**
  String get checkInHint;

  /// No description provided for @checkOutHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 10:00'**
  String get checkOutHint;

  /// No description provided for @smokingPolicy.
  ///
  /// In en, this message translates to:
  /// **'Smoking policy (optional)'**
  String get smokingPolicy;

  /// No description provided for @petsPolicy.
  ///
  /// In en, this message translates to:
  /// **'Pets policy (optional)'**
  String get petsPolicy;

  /// No description provided for @partyPolicy.
  ///
  /// In en, this message translates to:
  /// **'Party / event policy (optional)'**
  String get partyPolicy;

  /// No description provided for @additionalGuestPolicy.
  ///
  /// In en, this message translates to:
  /// **'Additional guest policy (optional)'**
  String get additionalGuestPolicy;

  /// No description provided for @priceHint8500.
  ///
  /// In en, this message translates to:
  /// **'e.g. 8500'**
  String get priceHint8500;

  /// No description provided for @weekendRate.
  ///
  /// In en, this message translates to:
  /// **'Weekend rate (optional)'**
  String get weekendRate;

  /// No description provided for @seasonalRate.
  ///
  /// In en, this message translates to:
  /// **'Seasonal rate (optional)'**
  String get seasonalRate;

  /// No description provided for @cleaningFee.
  ///
  /// In en, this message translates to:
  /// **'Cleaning fee (optional)'**
  String get cleaningFee;

  /// No description provided for @serviceFee.
  ///
  /// In en, this message translates to:
  /// **'Service fee (optional)'**
  String get serviceFee;

  /// No description provided for @extraGuestCharge.
  ///
  /// In en, this message translates to:
  /// **'Extra guest charge (optional)'**
  String get extraGuestCharge;

  /// No description provided for @securityDeposit.
  ///
  /// In en, this message translates to:
  /// **'Security deposit (optional)'**
  String get securityDeposit;

  /// No description provided for @addAvailability.
  ///
  /// In en, this message translates to:
  /// **'Add availability period'**
  String get addAvailability;

  /// No description provided for @startDateHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 2026-12-01'**
  String get startDateHint;

  /// No description provided for @endDateHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 2026-12-05'**
  String get endDateHint;

  /// No description provided for @note.
  ///
  /// In en, this message translates to:
  /// **'Note (optional)'**
  String get note;

  /// No description provided for @selectLocation.
  ///
  /// In en, this message translates to:
  /// **'Select location'**
  String get selectLocation;

  /// No description provided for @pickOnMap.
  ///
  /// In en, this message translates to:
  /// **'Pick on map'**
  String get pickOnMap;

  /// No description provided for @noLocation.
  ///
  /// In en, this message translates to:
  /// **'No location captured yet.'**
  String get noLocation;

  /// No description provided for @addImages.
  ///
  /// In en, this message translates to:
  /// **'Add images'**
  String get addImages;

  /// No description provided for @summaryTitle.
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get summaryTitle;

  /// No description provided for @summaryCategory.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get summaryCategory;

  /// No description provided for @summaryPropertyType.
  ///
  /// In en, this message translates to:
  /// **'Property type'**
  String get summaryPropertyType;

  /// No description provided for @summaryIntent.
  ///
  /// In en, this message translates to:
  /// **'Intent'**
  String get summaryIntent;

  /// No description provided for @summaryAddress.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get summaryAddress;

  /// No description provided for @summaryCity.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get summaryCity;

  /// No description provided for @summaryCounty.
  ///
  /// In en, this message translates to:
  /// **'County'**
  String get summaryCounty;

  /// No description provided for @summaryBedrooms.
  ///
  /// In en, this message translates to:
  /// **'Bedrooms'**
  String get summaryBedrooms;

  /// No description provided for @summaryBathrooms.
  ///
  /// In en, this message translates to:
  /// **'Bathrooms'**
  String get summaryBathrooms;

  /// No description provided for @summaryAmenities.
  ///
  /// In en, this message translates to:
  /// **'Amenities'**
  String get summaryAmenities;

  /// No description provided for @summaryFloorArea.
  ///
  /// In en, this message translates to:
  /// **'Floor area'**
  String get summaryFloorArea;

  /// No description provided for @summaryOfficeRooms.
  ///
  /// In en, this message translates to:
  /// **'Office rooms'**
  String get summaryOfficeRooms;

  /// No description provided for @summaryFacilities.
  ///
  /// In en, this message translates to:
  /// **'Facilities'**
  String get summaryFacilities;

  /// No description provided for @summaryPermittedUse.
  ///
  /// In en, this message translates to:
  /// **'Permitted use'**
  String get summaryPermittedUse;

  /// No description provided for @summaryAdvertisedPrice.
  ///
  /// In en, this message translates to:
  /// **'Advertised price'**
  String get summaryAdvertisedPrice;

  /// No description provided for @summaryAvailability.
  ///
  /// In en, this message translates to:
  /// **'Availability'**
  String get summaryAvailability;

  /// No description provided for @summaryHostel.
  ///
  /// In en, this message translates to:
  /// **'Hostel'**
  String get summaryHostel;

  /// No description provided for @summaryRooms.
  ///
  /// In en, this message translates to:
  /// **'Rooms'**
  String get summaryRooms;

  /// No description provided for @summaryInstitution.
  ///
  /// In en, this message translates to:
  /// **'Institution'**
  String get summaryInstitution;

  /// No description provided for @summaryAccommodation.
  ///
  /// In en, this message translates to:
  /// **'Accommodation'**
  String get summaryAccommodation;

  /// No description provided for @summaryMaxGuests.
  ///
  /// In en, this message translates to:
  /// **'Max guests'**
  String get summaryMaxGuests;

  /// No description provided for @summaryServices.
  ///
  /// In en, this message translates to:
  /// **'Services'**
  String get summaryServices;

  /// No description provided for @summaryAvailabilityPeriods.
  ///
  /// In en, this message translates to:
  /// **'Availability periods'**
  String get summaryAvailabilityPeriods;

  /// No description provided for @summaryLocation.
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get summaryLocation;

  /// No description provided for @summaryImages.
  ///
  /// In en, this message translates to:
  /// **'Images'**
  String get summaryImages;

  /// No description provided for @summaryVideo.
  ///
  /// In en, this message translates to:
  /// **'Video'**
  String get summaryVideo;

  /// No description provided for @propertyUpdated.
  ///
  /// In en, this message translates to:
  /// **'Property updated'**
  String get propertyUpdated;

  /// No description provided for @propertyCreated.
  ///
  /// In en, this message translates to:
  /// **'Property created successfully'**
  String get propertyCreated;

  /// No description provided for @failedWithError.
  ///
  /// In en, this message translates to:
  /// **'Failed: {error}'**
  String failedWithError(String error);

  /// No description provided for @sizeUnitKm.
  ///
  /// In en, this message translates to:
  /// **'Kilometres (km)'**
  String get sizeUnitKm;

  /// No description provided for @sizeUnitM.
  ///
  /// In en, this message translates to:
  /// **'Metres (m)'**
  String get sizeUnitM;

  /// No description provided for @sizeUnitMiles.
  ///
  /// In en, this message translates to:
  /// **'Miles'**
  String get sizeUnitMiles;

  /// No description provided for @selectedCount.
  ///
  /// In en, this message translates to:
  /// **'{count} selected'**
  String selectedCount(int count);

  /// No description provided for @continueAction.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get continueAction;

  /// No description provided for @listingIntent.
  ///
  /// In en, this message translates to:
  /// **'Listing intent'**
  String get listingIntent;

  /// No description provided for @marketCategoryLabel.
  ///
  /// In en, this message translates to:
  /// **'Market category'**
  String get marketCategoryLabel;

  /// No description provided for @intendedAudience.
  ///
  /// In en, this message translates to:
  /// **'Intended audience'**
  String get intendedAudience;

  /// No description provided for @intendedAudienceHelp.
  ///
  /// In en, this message translates to:
  /// **'Describes who the property is suited to, not an eligibility restriction.'**
  String get intendedAudienceHelp;

  /// No description provided for @intendedAudienceIncompatible.
  ///
  /// In en, this message translates to:
  /// **'This audience does not suit the selected category. Pick a compatible one.'**
  String get intendedAudienceIncompatible;

  /// No description provided for @audienceGeneral.
  ///
  /// In en, this message translates to:
  /// **'General'**
  String get audienceGeneral;

  /// No description provided for @audienceStudents.
  ///
  /// In en, this message translates to:
  /// **'Students'**
  String get audienceStudents;

  /// No description provided for @audienceProfessionals.
  ///
  /// In en, this message translates to:
  /// **'Professionals'**
  String get audienceProfessionals;

  /// No description provided for @audienceFamilies.
  ///
  /// In en, this message translates to:
  /// **'Families'**
  String get audienceFamilies;

  /// No description provided for @audienceTourists.
  ///
  /// In en, this message translates to:
  /// **'Tourists'**
  String get audienceTourists;

  /// No description provided for @intendedFor.
  ///
  /// In en, this message translates to:
  /// **'Intended for'**
  String get intendedFor;

  /// No description provided for @readyToUpload.
  ///
  /// In en, this message translates to:
  /// **'Ready to upload'**
  String get readyToUpload;

  /// No description provided for @imagesLabel.
  ///
  /// In en, this message translates to:
  /// **'Images'**
  String get imagesLabel;

  /// No description provided for @walkthroughVideo.
  ///
  /// In en, this message translates to:
  /// **'Walkthrough video'**
  String get walkthroughVideo;

  /// No description provided for @propertyImage.
  ///
  /// In en, this message translates to:
  /// **'Property image'**
  String get propertyImage;

  /// No description provided for @unknownSize.
  ///
  /// In en, this message translates to:
  /// **'unknown size'**
  String get unknownSize;

  /// No description provided for @moveEarlier.
  ///
  /// In en, this message translates to:
  /// **'Move image earlier'**
  String get moveEarlier;

  /// No description provided for @moveLater.
  ///
  /// In en, this message translates to:
  /// **'Move image later'**
  String get moveLater;

  /// No description provided for @setAsCover.
  ///
  /// In en, this message translates to:
  /// **'Set as cover'**
  String get setAsCover;

  /// No description provided for @allLabel.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get allLabel;

  /// No description provided for @noSiteVisits.
  ///
  /// In en, this message translates to:
  /// **'No site visits yet'**
  String get noSiteVisits;

  /// No description provided for @noSiteVisitsBody.
  ///
  /// In en, this message translates to:
  /// **'Site visit requests from renters will appear here.'**
  String get noSiteVisitsBody;

  /// No description provided for @statusLabel.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get statusLabel;

  /// No description provided for @details.
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get details;

  /// No description provided for @durationMinutes.
  ///
  /// In en, this message translates to:
  /// **'{minutes} minutes'**
  String durationMinutes(int minutes);

  /// No description provided for @visitOn.
  ///
  /// In en, this message translates to:
  /// **'Visit on {date}'**
  String visitOn(String date);

  /// No description provided for @genderPolicy.
  ///
  /// In en, this message translates to:
  /// **'Gender accommodation policy'**
  String get genderPolicy;

  /// No description provided for @furnishedStatus.
  ///
  /// In en, this message translates to:
  /// **'Furnished status'**
  String get furnishedStatus;

  /// No description provided for @condition.
  ///
  /// In en, this message translates to:
  /// **'Condition'**
  String get condition;

  /// No description provided for @distanceUnit.
  ///
  /// In en, this message translates to:
  /// **'Distance unit'**
  String get distanceUnit;

  /// No description provided for @constructionStatus.
  ///
  /// In en, this message translates to:
  /// **'Construction status'**
  String get constructionStatus;

  /// No description provided for @checkInTimeFull.
  ///
  /// In en, this message translates to:
  /// **'Check-in time (HH:MM, optional)'**
  String get checkInTimeFull;

  /// No description provided for @checkOutTimeFull.
  ///
  /// In en, this message translates to:
  /// **'Check-out time (HH:MM, optional)'**
  String get checkOutTimeFull;

  /// No description provided for @startDateLabel.
  ///
  /// In en, this message translates to:
  /// **'Start date (YYYY-MM-DD)'**
  String get startDateLabel;

  /// No description provided for @endDateLabel.
  ///
  /// In en, this message translates to:
  /// **'End date (YYYY-MM-DD)'**
  String get endDateLabel;

  /// No description provided for @enterValidNumber.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid number'**
  String get enterValidNumber;

  /// No description provided for @enterValidAmount.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid amount'**
  String get enterValidAmount;

  /// No description provided for @addressRequired.
  ///
  /// In en, this message translates to:
  /// **'Address is required'**
  String get addressRequired;

  /// No description provided for @cityRequired.
  ///
  /// In en, this message translates to:
  /// **'City is required'**
  String get cityRequired;

  /// No description provided for @countyRequired.
  ///
  /// In en, this message translates to:
  /// **'County is required'**
  String get countyRequired;

  /// No description provided for @totalUnitsRequired.
  ///
  /// In en, this message translates to:
  /// **'Total units is required'**
  String get totalUnitsRequired;

  /// No description provided for @kitchenType.
  ///
  /// In en, this message translates to:
  /// **'Kitchen type'**
  String get kitchenType;

  /// No description provided for @areaUnit.
  ///
  /// In en, this message translates to:
  /// **'Area unit'**
  String get areaUnit;

  /// No description provided for @layout.
  ///
  /// In en, this message translates to:
  /// **'Layout'**
  String get layout;

  /// No description provided for @floorNumber.
  ///
  /// In en, this message translates to:
  /// **'Floor number'**
  String get floorNumber;

  /// No description provided for @buildingName.
  ///
  /// In en, this message translates to:
  /// **'Building name'**
  String get buildingName;

  /// No description provided for @livingRoom.
  ///
  /// In en, this message translates to:
  /// **'Living room'**
  String get livingRoom;

  /// No description provided for @diningArea.
  ///
  /// In en, this message translates to:
  /// **'Dining area'**
  String get diningArea;

  /// No description provided for @balcony.
  ///
  /// In en, this message translates to:
  /// **'Balcony'**
  String get balcony;

  /// No description provided for @servantQuarters.
  ///
  /// In en, this message translates to:
  /// **'Servant quarters'**
  String get servantQuarters;

  /// No description provided for @study.
  ///
  /// In en, this message translates to:
  /// **'Study'**
  String get study;

  /// No description provided for @storage.
  ///
  /// In en, this message translates to:
  /// **'Storage'**
  String get storage;

  /// No description provided for @kitchenette.
  ///
  /// In en, this message translates to:
  /// **'Kitchen / kitchenette'**
  String get kitchenette;

  /// No description provided for @kitchens.
  ///
  /// In en, this message translates to:
  /// **'Kitchens'**
  String get kitchens;

  /// No description provided for @livingRooms.
  ///
  /// In en, this message translates to:
  /// **'Living rooms'**
  String get livingRooms;

  /// No description provided for @conferenceRooms.
  ///
  /// In en, this message translates to:
  /// **'Conference rooms'**
  String get conferenceRooms;

  /// No description provided for @boardroom.
  ///
  /// In en, this message translates to:
  /// **'Boardroom'**
  String get boardroom;

  /// No description provided for @loadingDocks.
  ///
  /// In en, this message translates to:
  /// **'Loading docks / areas'**
  String get loadingDocks;

  /// No description provided for @customerServiceArea.
  ///
  /// In en, this message translates to:
  /// **'Customer service area'**
  String get customerServiceArea;

  /// No description provided for @cancellationPolicy.
  ///
  /// In en, this message translates to:
  /// **'Cancellation policy'**
  String get cancellationPolicy;

  /// No description provided for @floorArea.
  ///
  /// In en, this message translates to:
  /// **'Floor area'**
  String get floorArea;

  /// No description provided for @guestsLabel.
  ///
  /// In en, this message translates to:
  /// **'Guests'**
  String get guestsLabel;

  /// No description provided for @maxGuestsLabel.
  ///
  /// In en, this message translates to:
  /// **'Max guests'**
  String get maxGuestsLabel;

  /// No description provided for @notApplicable.
  ///
  /// In en, this message translates to:
  /// **'Not applicable'**
  String get notApplicable;

  /// No description provided for @noneLabel.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get noneLabel;

  /// No description provided for @selectedCountShort.
  ///
  /// In en, this message translates to:
  /// **'{count} selected'**
  String selectedCountShort(int count);

  /// No description provided for @declaredCount.
  ///
  /// In en, this message translates to:
  /// **'{count} declared'**
  String declaredCount(int count);

  /// No description provided for @stepDetails.
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get stepDetails;

  /// No description provided for @stepRooms.
  ///
  /// In en, this message translates to:
  /// **'Rooms'**
  String get stepRooms;

  /// No description provided for @stepAmenities.
  ///
  /// In en, this message translates to:
  /// **'Amenities'**
  String get stepAmenities;

  /// No description provided for @stepRules.
  ///
  /// In en, this message translates to:
  /// **'Rules'**
  String get stepRules;

  /// No description provided for @stepPricing.
  ///
  /// In en, this message translates to:
  /// **'Pricing'**
  String get stepPricing;

  /// No description provided for @stepLocation.
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get stepLocation;

  /// No description provided for @stepMedia.
  ///
  /// In en, this message translates to:
  /// **'Media'**
  String get stepMedia;

  /// No description provided for @stepReview.
  ///
  /// In en, this message translates to:
  /// **'Review'**
  String get stepReview;

  /// No description provided for @subDetails.
  ///
  /// In en, this message translates to:
  /// **'Tell us about your property.'**
  String get subDetails;

  /// No description provided for @subRoomsStudent.
  ///
  /// In en, this message translates to:
  /// **'Configure rooms and bed spaces (only what applies).'**
  String get subRoomsStudent;

  /// No description provided for @subRoomsCommercial.
  ///
  /// In en, this message translates to:
  /// **'Space characteristics (only what applies).'**
  String get subRoomsCommercial;

  /// No description provided for @subRoomsShortStay.
  ///
  /// In en, this message translates to:
  /// **'Accommodation and guest capacity.'**
  String get subRoomsShortStay;

  /// No description provided for @subRoomsResidential.
  ///
  /// In en, this message translates to:
  /// **'Rooms and building characteristics (only what applies).'**
  String get subRoomsResidential;

  /// No description provided for @subAmenStudent.
  ///
  /// In en, this message translates to:
  /// **'Student facilities.'**
  String get subAmenStudent;

  /// No description provided for @subAmenCommercial.
  ///
  /// In en, this message translates to:
  /// **'Business infrastructure and facilities.'**
  String get subAmenCommercial;

  /// No description provided for @subAmenShortStay.
  ///
  /// In en, this message translates to:
  /// **'Furnishing and amenities.'**
  String get subAmenShortStay;

  /// No description provided for @subAmenResidential.
  ///
  /// In en, this message translates to:
  /// **'Amenities and facilities.'**
  String get subAmenResidential;

  /// No description provided for @subRulesStudent.
  ///
  /// In en, this message translates to:
  /// **'Student rules and services.'**
  String get subRulesStudent;

  /// No description provided for @subRulesCommercial.
  ///
  /// In en, this message translates to:
  /// **'Permitted use and compliance information.'**
  String get subRulesCommercial;

  /// No description provided for @subRulesShortStay.
  ///
  /// In en, this message translates to:
  /// **'Services, guest suitability and house rules.'**
  String get subRulesShortStay;

  /// No description provided for @subRulesResidential.
  ///
  /// In en, this message translates to:
  /// **'Utilities and property rules.'**
  String get subRulesResidential;

  /// No description provided for @subPricingShortStay.
  ///
  /// In en, this message translates to:
  /// **'Pricing, additional charges and availability.'**
  String get subPricingShortStay;

  /// No description provided for @subPricing.
  ///
  /// In en, this message translates to:
  /// **'Advertised pricing and availability.'**
  String get subPricing;

  /// No description provided for @subLocation.
  ///
  /// In en, this message translates to:
  /// **'Pinpoint the actual location on the map.'**
  String get subLocation;

  /// No description provided for @subMedia.
  ///
  /// In en, this message translates to:
  /// **'Add photos and a walkthrough video.'**
  String get subMedia;

  /// No description provided for @subReview.
  ///
  /// In en, this message translates to:
  /// **'Review before saving.'**
  String get subReview;

  /// No description provided for @createProperty.
  ///
  /// In en, this message translates to:
  /// **'Create property'**
  String get createProperty;

  /// No description provided for @saveProperty.
  ///
  /// In en, this message translates to:
  /// **'Save property'**
  String get saveProperty;

  /// No description provided for @nextStep.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get nextStep;

  /// No description provided for @backStep.
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get backStep;

  /// No description provided for @images.
  ///
  /// In en, this message translates to:
  /// **'Images'**
  String get images;

  /// No description provided for @video.
  ///
  /// In en, this message translates to:
  /// **'Video'**
  String get video;

  /// No description provided for @guests.
  ///
  /// In en, this message translates to:
  /// **'Guests'**
  String get guests;

  /// No description provided for @maxGuests.
  ///
  /// In en, this message translates to:
  /// **'Max guests'**
  String get maxGuests;

  /// No description provided for @availabilityPeriods.
  ///
  /// In en, this message translates to:
  /// **'Availability periods'**
  String get availabilityPeriods;

  /// No description provided for @floorAreaLabel.
  ///
  /// In en, this message translates to:
  /// **'Floor area'**
  String get floorAreaLabel;

  /// No description provided for @officeRooms.
  ///
  /// In en, this message translates to:
  /// **'Office rooms'**
  String get officeRooms;

  /// No description provided for @permittedUse.
  ///
  /// In en, this message translates to:
  /// **'Permitted use'**
  String get permittedUse;

  /// No description provided for @accommodation.
  ///
  /// In en, this message translates to:
  /// **'Accommodation'**
  String get accommodation;

  /// No description provided for @hostel.
  ///
  /// In en, this message translates to:
  /// **'Hostel'**
  String get hostel;

  /// No description provided for @rooms.
  ///
  /// In en, this message translates to:
  /// **'Rooms'**
  String get rooms;

  /// No description provided for @category.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get category;

  /// No description provided for @intent.
  ///
  /// In en, this message translates to:
  /// **'Intent'**
  String get intent;

  /// No description provided for @title.
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get title;

  /// No description provided for @address.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get address;

  /// No description provided for @city.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get city;

  /// No description provided for @bathrooms.
  ///
  /// In en, this message translates to:
  /// **'Bathrooms'**
  String get bathrooms;

  /// No description provided for @facilities.
  ///
  /// In en, this message translates to:
  /// **'Facilities'**
  String get facilities;

  /// No description provided for @sizeUnitSqm.
  ///
  /// In en, this message translates to:
  /// **'sqm'**
  String get sizeUnitSqm;

  /// No description provided for @propertyRules.
  ///
  /// In en, this message translates to:
  /// **'Property rules'**
  String get propertyRules;

  /// No description provided for @permittedBusinessUse.
  ///
  /// In en, this message translates to:
  /// **'Permitted business use'**
  String get permittedBusinessUse;

  /// No description provided for @suitableFor.
  ///
  /// In en, this message translates to:
  /// **'Suitable for'**
  String get suitableFor;

  /// No description provided for @servicesInclusions.
  ///
  /// In en, this message translates to:
  /// **'Services and inclusions'**
  String get servicesInclusions;

  /// No description provided for @guestRules.
  ///
  /// In en, this message translates to:
  /// **'Guest rules and policies'**
  String get guestRules;

  /// No description provided for @advertisedAvailability.
  ///
  /// In en, this message translates to:
  /// **'Advertised availability periods'**
  String get advertisedAvailability;

  /// No description provided for @propertyLocation.
  ///
  /// In en, this message translates to:
  /// **'Property location'**
  String get propertyLocation;

  /// No description provided for @savedCoordinates.
  ///
  /// In en, this message translates to:
  /// **'Saved coordinates'**
  String get savedCoordinates;

  /// No description provided for @photosVideo.
  ///
  /// In en, this message translates to:
  /// **'Photos and walkthrough video'**
  String get photosVideo;

  /// No description provided for @roomN.
  ///
  /// In en, this message translates to:
  /// **'Room {n}'**
  String roomN(String n);

  /// No description provided for @periodN.
  ///
  /// In en, this message translates to:
  /// **'Period {n}'**
  String periodN(String n);

  /// No description provided for @fieldRequired.
  ///
  /// In en, this message translates to:
  /// **'{label} is required'**
  String fieldRequired(String label);

  /// No description provided for @availabilityMarketing.
  ///
  /// In en, this message translates to:
  /// **'Availability is a marketing status only. It does not change tenancy or occupancy records.'**
  String get availabilityMarketing;

  /// No description provided for @addRoomsNotice.
  ///
  /// In en, this message translates to:
  /// **'Add rooms and bed spaces. A hostel with many rooms is one property — not many listings.'**
  String get addRoomsNotice;

  /// No description provided for @advertisedRulesTenancy.
  ///
  /// In en, this message translates to:
  /// **'Advertised rules are informational and do not replace enforceable tenancy contract terms.'**
  String get advertisedRulesTenancy;

  /// No description provided for @priceUnitNotice.
  ///
  /// In en, this message translates to:
  /// **'A room priced per month is not shown as a per-bed price. Set the price unit to match what is advertised.'**
  String get priceUnitNotice;

  /// No description provided for @advertisedRulesBooking.
  ///
  /// In en, this message translates to:
  /// **'Advertised rules are informational and do not replace enforceable booking terms.'**
  String get advertisedRulesBooking;

  /// No description provided for @listedChargesIncluded.
  ///
  /// In en, this message translates to:
  /// **'Listed charges are included in the price'**
  String get listedChargesIncluded;

  /// No description provided for @availabilityMarketingBooking.
  ///
  /// In en, this message translates to:
  /// **'Availability is a marketing status only. It does not represent a confirmed booking or change tenancy records.'**
  String get availabilityMarketingBooking;

  /// No description provided for @captureLocationNotice.
  ///
  /// In en, this message translates to:
  /// **'Capture the actual property location once. Used for maps, discovery and directions. GetKeja does not continuously track you.'**
  String get captureLocationNotice;

  /// No description provided for @mediaNotice.
  ///
  /// In en, this message translates to:
  /// **'Add property images and an optional short walkthrough video. Images up to 10 MB each; video up to 150 MB and 3 minutes.'**
  String get mediaNotice;

  /// No description provided for @errValidation.
  ///
  /// In en, this message translates to:
  /// **'Please check the highlighted fields.'**
  String get errValidation;

  /// No description provided for @errNotFound.
  ///
  /// In en, this message translates to:
  /// **'The requested item was not found.'**
  String get errNotFound;

  /// No description provided for @errForbidden.
  ///
  /// In en, this message translates to:
  /// **'You do not have permission to do that.'**
  String get errForbidden;

  /// No description provided for @errUnauthorized.
  ///
  /// In en, this message translates to:
  /// **'Please sign in to continue.'**
  String get errUnauthorized;

  /// No description provided for @errConflict.
  ///
  /// In en, this message translates to:
  /// **'That change conflicts with existing data.'**
  String get errConflict;

  /// No description provided for @errRateLimited.
  ///
  /// In en, this message translates to:
  /// **'Too many attempts. Please try again shortly.'**
  String get errRateLimited;

  /// No description provided for @errGeneric.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Please try again.'**
  String get errGeneric;

  /// No description provided for @stepLandDetails.
  ///
  /// In en, this message translates to:
  /// **'Land details'**
  String get stepLandDetails;

  /// No description provided for @landArea.
  ///
  /// In en, this message translates to:
  /// **'Land area'**
  String get landArea;

  /// No description provided for @landAreaHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. 0.5'**
  String get landAreaHint;

  /// No description provided for @landAreaRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid land area'**
  String get landAreaRequired;

  /// No description provided for @landAreaUnit.
  ///
  /// In en, this message translates to:
  /// **'Area unit'**
  String get landAreaUnit;

  /// No description provided for @landTenure.
  ///
  /// In en, this message translates to:
  /// **'Tenure'**
  String get landTenure;

  /// No description provided for @landUse.
  ///
  /// In en, this message translates to:
  /// **'Land use'**
  String get landUse;

  /// No description provided for @landPlotRef.
  ///
  /// In en, this message translates to:
  /// **'Plot reference'**
  String get landPlotRef;

  /// No description provided for @landPlotRefHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. L.R. 1234/5'**
  String get landPlotRefHint;

  /// No description provided for @landZoning.
  ///
  /// In en, this message translates to:
  /// **'Zoning'**
  String get landZoning;

  /// No description provided for @landZoningHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Residential'**
  String get landZoningHint;

  /// No description provided for @landAccessRoad.
  ///
  /// In en, this message translates to:
  /// **'Access road'**
  String get landAccessRoad;

  /// No description provided for @landAccessRoadHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Tarmac, 6m'**
  String get landAccessRoadHint;

  /// No description provided for @landUtilities.
  ///
  /// In en, this message translates to:
  /// **'Utilities'**
  String get landUtilities;

  /// No description provided for @landUtilitiesHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Water, electricity nearby'**
  String get landUtilitiesHint;

  /// No description provided for @landTopography.
  ///
  /// In en, this message translates to:
  /// **'Topography'**
  String get landTopography;

  /// No description provided for @landTopographyHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Flat, gentle slope'**
  String get landTopographyHint;

  /// No description provided for @landWaterAvailable.
  ///
  /// In en, this message translates to:
  /// **'Water available'**
  String get landWaterAvailable;

  /// No description provided for @moderator.
  ///
  /// In en, this message translates to:
  /// **'Moderator'**
  String get moderator;

  /// No description provided for @moderatorDashboard.
  ///
  /// In en, this message translates to:
  /// **'Moderation dashboard'**
  String get moderatorDashboard;

  /// No description provided for @moderationQueue.
  ///
  /// In en, this message translates to:
  /// **'Review queue'**
  String get moderationQueue;

  /// No description provided for @pendingReview.
  ///
  /// In en, this message translates to:
  /// **'Pending review'**
  String get pendingReview;

  /// No description provided for @approved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get approved;

  /// No description provided for @rejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get rejected;

  /// No description provided for @reviewListing.
  ///
  /// In en, this message translates to:
  /// **'Review listing'**
  String get reviewListing;

  /// No description provided for @approveListing.
  ///
  /// In en, this message translates to:
  /// **'Approve listing'**
  String get approveListing;

  /// No description provided for @rejectListing.
  ///
  /// In en, this message translates to:
  /// **'Reject listing'**
  String get rejectListing;

  /// No description provided for @rejectionReason.
  ///
  /// In en, this message translates to:
  /// **'Rejection reason'**
  String get rejectionReason;

  /// No description provided for @rejectionReasonHint.
  ///
  /// In en, this message translates to:
  /// **'Explain what the provider must fix'**
  String get rejectionReasonHint;

  /// No description provided for @rejectionReasonRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter a rejection reason'**
  String get rejectionReasonRequired;

  /// No description provided for @approveConfirmTitle.
  ///
  /// In en, this message translates to:
  /// **'Approve this listing?'**
  String get approveConfirmTitle;

  /// No description provided for @approveConfirmBody.
  ///
  /// In en, this message translates to:
  /// **'The listing will be published if it meets all requirements.'**
  String get approveConfirmBody;

  /// No description provided for @rejectConfirmTitle.
  ///
  /// In en, this message translates to:
  /// **'Reject this listing?'**
  String get rejectConfirmTitle;

  /// No description provided for @rejectConfirmBody.
  ///
  /// In en, this message translates to:
  /// **'The provider will see your reason and can resubmit.'**
  String get rejectConfirmBody;

  /// No description provided for @queueEmpty.
  ///
  /// In en, this message translates to:
  /// **'No listings awaiting review'**
  String get queueEmpty;

  /// No description provided for @queueError.
  ///
  /// In en, this message translates to:
  /// **'Could not load the review queue'**
  String get queueError;

  /// No description provided for @loadMore.
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get loadMore;

  /// No description provided for @moderationDetail.
  ///
  /// In en, this message translates to:
  /// **'Listing review'**
  String get moderationDetail;

  /// No description provided for @coordinates.
  ///
  /// In en, this message translates to:
  /// **'Coordinates'**
  String get coordinates;

  /// No description provided for @submissionDate.
  ///
  /// In en, this message translates to:
  /// **'Submitted'**
  String get submissionDate;

  /// No description provided for @reviewStatus.
  ///
  /// In en, this message translates to:
  /// **'Review status'**
  String get reviewStatus;

  /// No description provided for @moderationHistory.
  ///
  /// In en, this message translates to:
  /// **'Moderation history'**
  String get moderationHistory;

  /// No description provided for @noHistory.
  ///
  /// In en, this message translates to:
  /// **'No previous decisions'**
  String get noHistory;

  /// No description provided for @publicationStatus.
  ///
  /// In en, this message translates to:
  /// **'Publication status'**
  String get publicationStatus;

  /// No description provided for @publicationReady.
  ///
  /// In en, this message translates to:
  /// **'Meets publication requirements'**
  String get publicationReady;

  /// No description provided for @publicationBlocked.
  ///
  /// In en, this message translates to:
  /// **'Does not meet publication requirements'**
  String get publicationBlocked;

  /// No description provided for @decision.
  ///
  /// In en, this message translates to:
  /// **'Decision'**
  String get decision;

  /// No description provided for @reason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get reason;

  /// No description provided for @listing.
  ///
  /// In en, this message translates to:
  /// **'Listing'**
  String get listing;

  /// No description provided for @listingIntentLabel.
  ///
  /// In en, this message translates to:
  /// **'Listing intent'**
  String get listingIntentLabel;

  /// No description provided for @inventoryScope.
  ///
  /// In en, this message translates to:
  /// **'Inventory scope'**
  String get inventoryScope;

  /// No description provided for @publicationNeedsAttention.
  ///
  /// In en, this message translates to:
  /// **'This listing needs attention before it can be published'**
  String get publicationNeedsAttention;

  /// No description provided for @fixClassification.
  ///
  /// In en, this message translates to:
  /// **'Complete the property classification'**
  String get fixClassification;

  /// No description provided for @fixLocation.
  ///
  /// In en, this message translates to:
  /// **'Add the city and county'**
  String get fixLocation;

  /// No description provided for @fixPricing.
  ///
  /// In en, this message translates to:
  /// **'Add a rent amount or advertised price'**
  String get fixPricing;

  /// No description provided for @fixInventory.
  ///
  /// In en, this message translates to:
  /// **'Check the advertised unit, room or bed'**
  String get fixInventory;

  /// No description provided for @fixLandDetails.
  ///
  /// In en, this message translates to:
  /// **'Add the land area and unit'**
  String get fixLandDetails;

  /// No description provided for @pubErrorUnknown.
  ///
  /// In en, this message translates to:
  /// **'The listing could not be published. Please review the details.'**
  String get pubErrorUnknown;

  /// No description provided for @listingRejectedNotice.
  ///
  /// In en, this message translates to:
  /// **'This listing was rejected and needs changes'**
  String get listingRejectedNotice;

  /// No description provided for @viewRejectionReason.
  ///
  /// In en, this message translates to:
  /// **'View reason'**
  String get viewRejectionReason;

  /// No description provided for @allStatuses.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get allStatuses;

  /// No description provided for @statusPendingReview.
  ///
  /// In en, this message translates to:
  /// **'Pending review'**
  String get statusPendingReview;

  /// No description provided for @statusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get statusRejected;

  /// No description provided for @statusApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get statusApproved;

  /// No description provided for @noRejectionReason.
  ///
  /// In en, this message translates to:
  /// **'No reason provided'**
  String get noRejectionReason;

  /// No description provided for @descriptionLabel.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get descriptionLabel;

  /// No description provided for @landDetails.
  ///
  /// In en, this message translates to:
  /// **'Land details'**
  String get landDetails;

  /// No description provided for @propertyLoadFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not load this property'**
  String get propertyLoadFailed;

  /// No description provided for @sectionNotApplicable.
  ///
  /// In en, this message translates to:
  /// **'This section does not apply to this property category. Showing the classification section instead.'**
  String get sectionNotApplicable;

  /// No description provided for @saveDraftFirst.
  ///
  /// In en, this message translates to:
  /// **'Save this draft first to edit the property details'**
  String get saveDraftFirst;

  /// No description provided for @returnToListing.
  ///
  /// In en, this message translates to:
  /// **'Back to listing'**
  String get returnToListing;

  /// No description provided for @select.
  ///
  /// In en, this message translates to:
  /// **'Select'**
  String get select;

  /// No description provided for @selectAll.
  ///
  /// In en, this message translates to:
  /// **'Select all'**
  String get selectAll;

  /// No description provided for @clearSelection.
  ///
  /// In en, this message translates to:
  /// **'Clear selection'**
  String get clearSelection;

  /// No description provided for @selected.
  ///
  /// In en, this message translates to:
  /// **'selected'**
  String get selected;

  /// No description provided for @bulkApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve selected'**
  String get bulkApprove;

  /// No description provided for @bulkReject.
  ///
  /// In en, this message translates to:
  /// **'Reject selected'**
  String get bulkReject;

  /// No description provided for @bulkApproveConfirm.
  ///
  /// In en, this message translates to:
  /// **'Approve selected listings?'**
  String get bulkApproveConfirm;

  /// No description provided for @bulkRejectConfirm.
  ///
  /// In en, this message translates to:
  /// **'Reject selected listings?'**
  String get bulkRejectConfirm;

  /// No description provided for @bulkProgress.
  ///
  /// In en, this message translates to:
  /// **'Working…'**
  String get bulkProgress;

  /// No description provided for @bulkResults.
  ///
  /// In en, this message translates to:
  /// **'Results'**
  String get bulkResults;

  /// No description provided for @bulkApprovedCount.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get bulkApprovedCount;

  /// No description provided for @bulkRejectedCount.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get bulkRejectedCount;

  /// No description provided for @bulkFailedCount.
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get bulkFailedCount;

  /// No description provided for @bulkItemApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get bulkItemApproved;

  /// No description provided for @bulkItemRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get bulkItemRejected;

  /// No description provided for @bulkItemFailed.
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get bulkItemFailed;

  /// No description provided for @bulkNoSelection.
  ///
  /// In en, this message translates to:
  /// **'Select at least one listing'**
  String get bulkNoSelection;

  /// No description provided for @bulkPartial.
  ///
  /// In en, this message translates to:
  /// **'Some listings could not be processed'**
  String get bulkPartial;

  /// No description provided for @bulkAllFailed.
  ///
  /// In en, this message translates to:
  /// **'No listings were processed'**
  String get bulkAllFailed;

  /// No description provided for @viewResults.
  ///
  /// In en, this message translates to:
  /// **'View results'**
  String get viewResults;

  /// No description provided for @close.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// No description provided for @providerOnboardingTitle.
  ///
  /// In en, this message translates to:
  /// **'Provider onboarding'**
  String get providerOnboardingTitle;

  /// No description provided for @providerOnboardingDescription.
  ///
  /// In en, this message translates to:
  /// **'Choose one or more categories. Draft profiles do not activate provider permissions; verification is still required.'**
  String get providerOnboardingDescription;

  /// No description provided for @providerCategoriesLabel.
  ///
  /// In en, this message translates to:
  /// **'Provider categories'**
  String get providerCategoriesLabel;

  /// No description provided for @providerIndividual.
  ///
  /// In en, this message translates to:
  /// **'Individual'**
  String get providerIndividual;

  /// No description provided for @providerBusiness.
  ///
  /// In en, this message translates to:
  /// **'Business / organization'**
  String get providerBusiness;

  /// No description provided for @providerContactPhone.
  ///
  /// In en, this message translates to:
  /// **'Contact phone'**
  String get providerContactPhone;

  /// No description provided for @providerTradingName.
  ///
  /// In en, this message translates to:
  /// **'Trading name (optional)'**
  String get providerTradingName;

  /// No description provided for @providerExistingProfiles.
  ///
  /// In en, this message translates to:
  /// **'Your provider profiles'**
  String get providerExistingProfiles;

  /// No description provided for @providerAddCategories.
  ///
  /// In en, this message translates to:
  /// **'Save selected categories'**
  String get providerAddCategories;

  /// No description provided for @providerDraftSaved.
  ///
  /// In en, this message translates to:
  /// **'Draft profile saved. Complete the checklist and submit it for verification.'**
  String get providerDraftSaved;

  /// No description provided for @providerCategoryRequired.
  ///
  /// In en, this message translates to:
  /// **'Choose at least one category'**
  String get providerCategoryRequired;

  /// No description provided for @providerDriversInviteOnly.
  ///
  /// In en, this message translates to:
  /// **'Drivers are added by a company invitation and assignment.'**
  String get providerDriversInviteOnly;

  /// No description provided for @providerStatusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft — finish setup'**
  String get providerStatusDraft;

  /// No description provided for @providerStatusPending.
  ///
  /// In en, this message translates to:
  /// **'Verification pending'**
  String get providerStatusPending;

  /// No description provided for @providerStatusApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get providerStatusApproved;

  /// No description provided for @providerStatusRejected.
  ///
  /// In en, this message translates to:
  /// **'Changes requested'**
  String get providerStatusRejected;

  /// No description provided for @providerStatusSuspended.
  ///
  /// In en, this message translates to:
  /// **'Suspended'**
  String get providerStatusSuspended;

  /// No description provided for @providerResumeSetup.
  ///
  /// In en, this message translates to:
  /// **'Resume setup'**
  String get providerResumeSetup;

  /// No description provided for @providerSubmitForVerification.
  ///
  /// In en, this message translates to:
  /// **'Submit for verification'**
  String get providerSubmitForVerification;

  /// No description provided for @providerRequiredField.
  ///
  /// In en, this message translates to:
  /// **'This field is required'**
  String get providerRequiredField;

  /// No description provided for @providerCategoryLandlord.
  ///
  /// In en, this message translates to:
  /// **'Landlord / property owner'**
  String get providerCategoryLandlord;

  /// No description provided for @providerCategoryCaretaker.
  ///
  /// In en, this message translates to:
  /// **'Caretaker'**
  String get providerCategoryCaretaker;

  /// No description provided for @providerCategoryAgent.
  ///
  /// In en, this message translates to:
  /// **'Real estate agent'**
  String get providerCategoryAgent;

  /// No description provided for @providerCategoryAgency.
  ///
  /// In en, this message translates to:
  /// **'Real estate agency'**
  String get providerCategoryAgency;

  /// No description provided for @providerCategoryManager.
  ///
  /// In en, this message translates to:
  /// **'Property manager'**
  String get providerCategoryManager;

  /// No description provided for @providerCategoryMoving.
  ///
  /// In en, this message translates to:
  /// **'Moving company / mover'**
  String get providerCategoryMoving;

  /// No description provided for @providerCategoryGarbage.
  ///
  /// In en, this message translates to:
  /// **'Garbage collection'**
  String get providerCategoryGarbage;

  /// No description provided for @providerCategoryLaundry.
  ///
  /// In en, this message translates to:
  /// **'Laundry services'**
  String get providerCategoryLaundry;

  /// No description provided for @providerCategoryCleaning.
  ///
  /// In en, this message translates to:
  /// **'Cleaning services'**
  String get providerCategoryCleaning;

  /// No description provided for @mfaEnrollmentRequiredTitle.
  ///
  /// In en, this message translates to:
  /// **'Set up required account security'**
  String get mfaEnrollmentRequiredTitle;

  /// No description provided for @mfaEnrollmentRequiredMessage.
  ///
  /// In en, this message translates to:
  /// **'Multi-factor authentication is required for every Get Keja account. Choose an authenticator app, phone, or verified email and verify it to continue.'**
  String get mfaEnrollmentRequiredMessage;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'sw'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'sw':
      return AppLocalizationsSw();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
