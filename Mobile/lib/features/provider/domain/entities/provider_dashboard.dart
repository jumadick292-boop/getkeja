// Provider dashboard entity (foundation).
class ProviderDashboard {
  const ProviderDashboard({
    required this.newEligibleRequests,
    required this.assignedRequests,
    required this.pendingResponses,
    required this.acceptedJobs,
    required this.upcomingJobs,
    required this.activeJobs,
    required this.completedJobs,
    required this.cancelledJobs,
    required this.pendingQuotations,
    this.acceptedQuotations = 0,
    this.scheduledToday = 0,
    this.awaitingConfirmation = 0,
    this.overdueOrInterrupted = 0,
    this.unresolvedComplaints = 0,
  });

  final int newEligibleRequests;
  final int assignedRequests;
  final int pendingResponses;
  final int acceptedJobs;
  final int upcomingJobs;
  final int activeJobs;
  final int completedJobs;
  final int cancelledJobs;
  final int pendingQuotations;
  final int acceptedQuotations;
  final int scheduledToday;
  final int awaitingConfirmation;
  final int overdueOrInterrupted;
  final int unresolvedComplaints;

  factory ProviderDashboard.fromJson(Map<String, dynamic> json) {
    final metrics = json['metrics'] is Map<String, dynamic>
        ? json['metrics'] as Map<String, dynamic>
        : json;
    int read(String key) =>
        ((metrics[key] ?? json[key]) as num?)?.toInt() ?? 0;
    return ProviderDashboard(
      newEligibleRequests: read('newEligibleRequests'),
      assignedRequests: read('assignedRequests'),
      pendingResponses: read('pendingResponses'),
      acceptedJobs: read('acceptedJobs'),
      upcomingJobs: read('upcomingJobs'),
      activeJobs: read('activeJobs'),
      completedJobs: read('completedJobs'),
      cancelledJobs: read('cancelledJobs'),
      pendingQuotations: read('pendingQuotations'),
      acceptedQuotations: read('acceptedQuotations'),
      scheduledToday: read('scheduledToday'),
      awaitingConfirmation: read('awaitingConfirmation'),
      overdueOrInterrupted: read('overdueOrInterrupted'),
      unresolvedComplaints: read('unresolvedComplaints'),
    );
  }
}