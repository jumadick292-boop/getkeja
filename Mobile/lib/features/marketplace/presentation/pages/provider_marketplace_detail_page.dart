// Provider marketplace detail (Task 13.5) — view request, submit quotation, advance job.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:url_launcher/url_launcher.dart';

class ProviderMarketplaceDetailPage extends ConsumerStatefulWidget {
  const ProviderMarketplaceDetailPage({super.key, required this.requestId});

  final String requestId;

  @override
  ConsumerState<ProviderMarketplaceDetailPage> createState() =>
      _ProviderMarketplaceDetailPageState();
}

class _ProviderMarketplaceDetailPageState
    extends ConsumerState<ProviderMarketplaceDetailPage> {
  final _amountController = TextEditingController();
  final _itemController = TextEditingController();
  final _termsController = TextEditingController();
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(
      () => ref
          .read(providerMarketplaceDetailProvider(widget.requestId).notifier)
          .load(widget.requestId),
    );
  }

  @override
  void dispose() {
    _amountController.dispose();
    _itemController.dispose();
    _termsController.dispose();
    super.dispose();
  }

  String? _resolveProfileId() {
    final data = ref
        .read(providerMarketplaceDetailProvider(widget.requestId))
        .asData
        ?.value;
    if (data == null) return null;
    final assigned = data['assignedProviderId'] as String?;
    if (assigned != null) return assigned;
    final eligible = data['eligibleProfileIds'];
    if (eligible is List && eligible.isNotEmpty)
      return eligible.first as String?;
    return null;
  }

  Future<void> _submitQuotation() async {
    final amount = double.tryParse(_amountController.text.trim());
    if (amount == null || amount < 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid total amount')),
      );
      return;
    }
    final profileId = _resolveProfileId();
    if (profileId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No provider profile available to quote with'),
        ),
      );
      return;
    }
    setState(() => _submitting = true);
    final body = <String, dynamic>{
      'profileId': profileId,
      'currency': 'KES',
      'items': [
        <String, dynamic>{
          'description': _itemController.text.trim().isEmpty
              ? 'Service'
              : _itemController.text.trim(),
          'quantity': 1,
          'unitPrice': amount,
          'amount': amount,
        },
      ],
      'subtotalAmount': amount,
      'totalAmount': amount,
      'validUntil': DateTime.now()
          .add(const Duration(days: 7))
          .toIso8601String(),
      if (_termsController.text.isNotEmpty)
        'terms': _termsController.text.trim(),
    };
    try {
      await ref
          .read(providerMarketplaceDetailProvider(widget.requestId).notifier)
          .submitQuotation(widget.requestId, body);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not submit quotation: $error')),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  String? _providerOperationsJobPath(String workflow, String jobId) {
    final path = switch (workflow) {
      'cleaning' => '/cleaning-operations/provider/jobs',
      'finishing' => '/finishing-operations/provider/jobs',
      'garbage' => '/garbage/provider/jobs',
      'home_maintenance' => '/home-maintenance/provider/jobs',
      'installation' => '/installation-operations/provider/jobs',
      'laundry' => '/laundry/provider/orders',
      'moving' => '/provider/moving/jobs',
      _ => null,
    };
    return path == null ? null : '$path/$jobId';
  }

  Future<void> _openOperationsJob() async {
    setState(() => _submitting = true);
    try {
      final job = await ref
          .read(providerMarketplaceDetailProvider(widget.requestId).notifier)
          .createOperationsJob(widget.requestId);
      final jobId = job['id'] as String?;
      final workflow = job['workflow'] as String?;
      if (jobId == null || jobId.isEmpty || workflow == null) {
        throw StateError('The operations workflow response is incomplete');
      }
      final path = _providerOperationsJobPath(workflow, jobId);
      if (path == null) {
        throw StateError('No provider page is configured for this workflow');
      }
      if (!mounted) return;
      context.push(path);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not open the service workflow. Try again.'),
        ),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _openAttachment(String attachmentId) async {
    try {
      final result = await ref
          .read(marketplaceRepositoryProvider)
          .getAttachmentDownloadUrl(attachmentId);
      final url = result['url'] as String?;
      if (url == null ||
          !await launchUrl(
            Uri.parse(url),
            mode: LaunchMode.externalApplication,
          )) {
        throw StateError('Attachment URL could not be opened');
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not open this attachment. Try again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(
      providerMarketplaceDetailProvider(widget.requestId),
    );
    return Scaffold(
      appBar: AppBar(title: const Text('Request')),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Could not load this request.'),
              TextButton(
                onPressed: () => ref
                    .read(
                      providerMarketplaceDetailProvider(
                        widget.requestId,
                      ).notifier,
                    )
                    .load(widget.requestId),
                child: const Text('Try again'),
              ),
            ],
          ),
        ),
        data: (data) {
          final status = data['status'] as String? ?? 'open';
          final description = data['description'] as String? ?? '';
          final assigned = data['assignedProviderId'] as String?;
          final domain = data['domain'] as String? ?? '';
          final serviceAddress = data['serviceAddress'] as String?;
          final serviceLocation = [
            data['serviceCity']?.toString(),
            data['serviceCounty']?.toString(),
          ].whereType<String>().where((value) => value.isNotEmpty).join(', ');
          final attachments =
              (data['attachments'] as List? ?? const <dynamic>[])
                  .whereType<Map<String, dynamic>>()
                  .toList();
          final cleaningDetails = data['details'] is Map
              ? (data['details'] as Map).cast<String, dynamic>()
              : const <String, dynamic>{};
          final cleaningRows = <String, String>{
            'Property type': '${cleaningDetails['propertyType'] ?? ''}',
            'Cleaning type': '${cleaningDetails['cleaningType'] ?? ''}',
            'Size': '${cleaningDetails['approximateSize'] ?? ''}',
            'Rooms': '${cleaningDetails['rooms'] ?? ''}',
            'Areas': '${cleaningDetails['areas'] ?? ''}',
            'Condition': '${cleaningDetails['condition'] ?? ''}',
            'Frequency': '${cleaningDetails['frequency'] ?? ''}',
            'Tasks': (cleaningDetails['requestedTasks'] as List? ?? const [])
                .join(', '),
            'Access instructions':
                '${cleaningDetails['accessInstructions'] ?? ''}',
          }.entries.where((entry) => entry.value.isNotEmpty).toList();
          final quotable = status == 'open' || status == 'quoted';
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                'Status: ${status.toUpperCase()}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Text(description),
              if (attachments.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(
                  'Request attachments',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                for (final attachment in attachments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.attach_file),
                    title: Text(
                      attachment['fileName'] as String? ?? 'Request attachment',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    trailing: const Icon(Icons.download_outlined),
                    onTap: () => _openAttachment(attachment['id'] as String),
                  ),
              ],
              if (serviceAddress != null && serviceAddress.isNotEmpty) ...[
                const SizedBox(height: 12),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.location_on_outlined),
                  title: Text(serviceAddress),
                  subtitle: serviceLocation.isEmpty
                      ? null
                      : Text(serviceLocation),
                ),
              ],
              if (domain == 'cleaning' && cleaningRows.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(
                  'Cleaning requirements',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                for (final entry in cleaningRows)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(entry.key),
                    subtitle: Text(entry.value),
                  ),
              ],
              const SizedBox(height: 24),
              if (quotable) ...[
                Text(
                  'Submit a quotation',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                TextFormField(
                  controller: _itemController,
                  decoration: const InputDecoration(
                    labelText: 'Item / description',
                  ),
                ),
                TextFormField(
                  controller: _amountController,
                  decoration: const InputDecoration(
                    labelText: 'Total amount (KES)',
                  ),
                  keyboardType: TextInputType.number,
                ),
                TextFormField(
                  controller: _termsController,
                  decoration: const InputDecoration(
                    labelText: 'Terms (optional)',
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _submitting ? null : _submitQuotation,
                  child: _submitting
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Send quotation'),
                ),
              ],
              if (assigned != null && status == 'accepted') ...[
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: _submitting ? null : _openOperationsJob,
                  child: _submitting
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(
                          data['operationsJob'] is Map
                              ? 'Open service job'
                              : 'Create service job',
                        ),
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}
