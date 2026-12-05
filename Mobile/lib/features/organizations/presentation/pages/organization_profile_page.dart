import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:file_picker/file_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

Map<String, Object?> _organizationMap(Object? value) {
  if (value is Map) {
    return value.map((key, item) => MapEntry(key.toString(), item));
  }
  return <String, Object?>{};
}

class OrganizationProfilePage extends ConsumerStatefulWidget {
  const OrganizationProfilePage({super.key, required this.organizationId});

  final String organizationId;

  @override
  ConsumerState<OrganizationProfilePage> createState() =>
      _OrganizationProfilePageState();
}

class _OrganizationProfilePageState
    extends ConsumerState<OrganizationProfilePage> {
  static const List<String> _fields = [
    'name',
    'description',
    'contactEmail',
    'contactPhone',
    'address',
    'city',
    'county',
    'country',
    'registrationNumber',
    'taxId',
    'logoUrl',
    'websiteUrl',
  ];

  final Map<String, TextEditingController> _controllers = {};
  Map<String, Object?> _profile = {};
  List<Map<String, Object?>> _verification = [];
  List<Map<String, Object?>> _verificationDocuments = [];
  List<Map<String, Object?>> _providerMedia = [];
  bool _isLoading = true;
  bool _isSaving = false;
  bool _isUploadingLogo = false;
  bool _isUploadingDocument = false;
  bool _publicCallEnabled = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    for (final field in _fields) {
      _controllers[field] = TextEditingController();
    }
    _load();
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.get<Map<String, dynamic>>(
          '/api/v1/profile/organizations/${widget.organizationId}/profile',
        ),
        api.get<Map<String, dynamic>>(
          '/api/v1/profile/organizations/${widget.organizationId}/profile/verification-records',
        ),
        api.get<Map<String, dynamic>>(
          '/api/v1/profile/organizations/${widget.organizationId}/profile/verification-documents',
        ),
      ]);
      final profile = _organizationMap(results[0].data?['data']);
      final historyData = results[1].data?['data'];
      final documentData = results[2].data?['data'];
      final verification = historyData is List
          ? historyData.map(_organizationMap).toList()
          : <Map<String, Object?>>[];
      final documents = documentData is List
          ? documentData.map(_organizationMap).toList()
          : <Map<String, Object?>>[];
      if (profile.isEmpty)
        throw const FormatException('Organization profile was empty.');
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _verification = verification;
        _verificationDocuments = documents;
        _publicCallEnabled = profile['publicCallEnabled'] == true;
        for (final field in _fields) {
          _controllers[field]!.text = profile[field]?.toString() ?? '';
        }
      });
      if (mounted && profile['canEdit'] == true) {
        await _loadProviderMedia();
      }
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to load organization profile: $error');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _uploadVerificationDocument() async {
    if (_profile['canEdit'] != true) return;
    try {
      final files = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
      );
      if (files.isEmpty || !mounted) return;
      final file = files.first;
      if (file.path == null)
        throw const FormatException('Could not read the selected file.');
      final fileLength = await file.length();
      if (fileLength == null)
        throw const FormatException('Could not read the selected file size.');
      if (fileLength > 10 * 1024 * 1024) {
        throw const FormatException('Choose a document no larger than 10 MB.');
      }
      setState(() {
        _isUploadingDocument = true;
        _error = null;
      });
      await ref
          .read(apiClientProvider)
          .uploadVerificationDocument(
            filePath: file.path!,
            fileName: file.name,
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/profile/verification-documents',
          );
      await _load();
    } catch (error) {
      if (mounted)
        setState(
          () => _error = 'Unable to upload verification document: $error',
        );
    } finally {
      if (mounted) setState(() => _isUploadingDocument = false);
    }
  }

  Future<void> _openVerificationDocument(String documentId) async {
    try {
      final response = await ref
          .read(apiClientProvider)
          .get<Map<String, dynamic>>(
            '/api/v1/profile/verification-documents/$documentId/download-url',
          );
      final url = _organizationMap(response.data?['data'])['url']?.toString();
      if (url == null ||
          !await launchUrl(
            Uri.parse(url),
            mode: LaunchMode.externalApplication,
          )) {
        throw const FormatException('Could not open the secure document link.');
      }
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to open verification document: $error');
    }
  }

  Future<void> _save() async {
    if (_profile['canEdit'] != true) return;
    setState(() {
      _isSaving = true;
      _error = null;
    });
    try {
      final body = <String, Object?>{
        for (final field in _fields)
          if (_controllers[field]!.text.trim().isNotEmpty)
            field: _controllers[field]!.text.trim(),
        'contactPhone': _controllers['contactPhone']!.text.trim(),
        'publicCallEnabled': _publicCallEnabled,
      };
      await ref
          .read(apiClientProvider)
          .patch<Map<String, dynamic>>(
            '/api/v1/profile/organizations/${widget.organizationId}/profile',
            data: body,
          );
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Organization profile updated')),
        );
      }
    } catch (error) {
      if (mounted)
        setState(
          () => _error = 'Unable to update organization profile: $error',
        );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _uploadLogo() async {
    try {
      final image = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        imageQuality: 85,
        maxWidth: 2048,
        maxHeight: 2048,
      );
      if (image == null || !mounted) return;
      setState(() {
        _isUploadingLogo = true;
        _error = null;
      });
      final url = await ref
          .read(apiClientProvider)
          .uploadProfileImage(
            filePath: image.path,
            fileName: image.name,
            kind: 'organization_logo',
            organizationId: widget.organizationId,
          );
      if (mounted) {
        _controllers['logoUrl']!.text = url;
        setState(() {});
      }
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to upload organization logo: $error');
    } finally {
      if (mounted) setState(() => _isUploadingLogo = false);
    }
  }

  Future<void> _loadProviderMedia() async {
    try {
      final media = await ref
          .read(apiClientProvider)
          .getProviderMedia(
            '/api/v1/profile/organizations/${widget.organizationId}/media',
          );
      if (mounted) setState(() => _providerMedia = media);
    } catch (error) {
      if (mounted)
        setState(
          () => _error = 'Unable to load organization portfolio: $error',
        );
    }
  }

  Future<void> _uploadCover() async {
    if (_profile['canEdit'] != true) return;
    final image = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      imageQuality: 85,
      maxWidth: 2048,
      maxHeight: 2048,
    );
    if (image == null || !mounted) return;
    setState(() => _isUploadingLogo = true);
    try {
      await ref
          .read(apiClientProvider)
          .uploadProviderCover(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/cover',
            filePath: image.path,
            fileName: image.name,
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to upload organization cover: $error');
    } finally {
      if (mounted) setState(() => _isUploadingLogo = false);
    }
  }

  Future<void> _uploadPhotos() async {
    if (_profile['canEdit'] != true) return;
    final available =
        30 -
        _providerMedia.where((item) => item['mediaType'] == 'photo').length;
    if (available <= 0) return;
    final files = await ImagePicker().pickMultiImage(
      imageQuality: 85,
      maxWidth: 2048,
      maxHeight: 2048,
    );
    if (files.isEmpty || !mounted) return;
    setState(() => _isUploadingLogo = true);
    try {
      await ref
          .read(apiClientProvider)
          .uploadProviderPhotos(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/photos',
            filePaths: files.take(available).map((file) => file.path).toList(),
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to upload organization photos: $error');
    } finally {
      if (mounted) setState(() => _isUploadingLogo = false);
    }
  }

  Future<void> _uploadVideo() async {
    if (_profile['canEdit'] != true) return;
    final file = await ImagePicker().pickVideo(
      source: ImageSource.gallery,
      maxDuration: const Duration(minutes: 3),
    );
    if (file == null || !mounted) return;
    setState(() => _isUploadingLogo = true);
    try {
      await ref
          .read(apiClientProvider)
          .uploadProviderVideo(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/video',
            filePath: file.path,
            fileName: file.name,
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to upload organization video: $error');
    } finally {
      if (mounted) setState(() => _isUploadingLogo = false);
    }
  }

  Future<void> _publishMedia(Map<String, Object?> item) async {
    final mediaId = item['id']?.toString();
    if (mediaId == null) return;
    try {
      await ref
          .read(apiClientProvider)
          .updateProviderMedia(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/$mediaId',
            data: <String, dynamic>{'publishStatus': 'published'},
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to publish organization media: $error');
    }
  }

  Future<void> _deleteMedia(Map<String, Object?> item) async {
    final mediaId = item['id']?.toString();
    if (mediaId == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete media'),
        content: const Text(
          'Remove this media from the organization portfolio?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ref
          .read(apiClientProvider)
          .deleteProviderMedia(
            '/api/v1/profile/organizations/${widget.organizationId}/media/$mediaId',
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to delete organization media: $error');
    }
  }

  Future<void> _editMedia(Map<String, Object?> item) async {
    final mediaId = item['id']?.toString();
    if (mediaId == null) return;
    final captionController = TextEditingController(
      text: item['caption']?.toString() ?? '',
    );
    final categoryController = TextEditingController(
      text: item['categoryId']?.toString() ?? '',
    );
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Edit portfolio item'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: captionController,
              maxLength: 500,
              decoration: const InputDecoration(labelText: 'Caption'),
            ),
            TextField(
              controller: categoryController,
              decoration: const InputDecoration(
                labelText: 'Active service category ID',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (saved != true || !mounted) return;
    try {
      await ref
          .read(apiClientProvider)
          .updateProviderMedia(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/$mediaId',
            data: <String, dynamic>{
              'caption': captionController.text.trim(),
              'categoryId': categoryController.text.trim().isEmpty
                  ? null
                  : categoryController.text.trim(),
            },
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Unable to update organization media: $error');
      }
    } finally {
      captionController.dispose();
      categoryController.dispose();
    }
  }

  Future<void> _moveMedia(Map<String, Object?> item, int direction) async {
    final media = List<Map<String, Object?>>.from(_providerMedia);
    media.sort(
      (left, right) => (left['sortOrder'] as num? ?? 0).compareTo(
        right['sortOrder'] as num? ?? 0,
      ),
    );
    final index = media.indexWhere((row) => row['id'] == item['id']);
    final target = index + direction;
    if (index < 0 || target < 0 || target >= media.length) return;
    media.insert(target, media.removeAt(index));
    try {
      await ref
          .read(apiClientProvider)
          .reorderProviderMedia(
            path:
                '/api/v1/profile/organizations/${widget.organizationId}/media/reorder',
            mediaIds: media
                .map((row) => row['id']?.toString())
                .whereType<String>()
                .toList(),
          );
      await _loadProviderMedia();
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Unable to reorder organization media: $error');
      }
    }
  }

  Future<void> _editLocation() async {
    if (_profile['canEdit'] != true) return;
    final saved = await context.push<bool>(
      '/profile/location',
      extra: <String, Object?>{
        'organizationId': widget.organizationId,
        'locationType': 'business_office',
        if (_profile['latitude'] != null && _profile['longitude'] != null)
          'location': <String, Object?>{
            'latitude': _profile['latitude'],
            'longitude': _profile['longitude'],
            'formattedAddress': _profile['address'],
          },
      },
    );
    if (saved == true && mounted) await _load();
  }

  Future<void> _submitForReview() async {
    if (_profile['canEdit'] != true) return;
    setState(() {
      _isSaving = true;
      _error = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .post<Map<String, dynamic>>(
            '/api/v1/profile/organizations/${widget.organizationId}/profile/submit',
          );
      await _load();
    } catch (error) {
      if (mounted)
        setState(() => _error = 'Unable to submit organization: $error');
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Organization profile')),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                if (_error != null)
                  AppNotice(
                    message: _error!,
                    type: NoticeType.error,
                    onDismiss: () => setState(() => _error = null),
                  ),
                Text(
                  'Organization profile fields do not grant members property or service permissions. Membership permissions are managed separately.',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
                if (_profile['canEdit'] != true)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text(
                      'Your organization membership allows viewing, but not editing this profile.',
                    ),
                  ),
                const SizedBox(height: 16),
                if (_profile['completion'] is Map)
                  Builder(
                    builder: (context) {
                      final completion = _organizationMap(
                        _profile['completion'],
                      );
                      final missing =
                          completion['missingFields'] as List? ?? const [];
                      return Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Organization profile · ${completion['completionPercentage'] ?? 0}% complete',
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 8),
                              LinearProgressIndicator(
                                value:
                                    ((completion['completionPercentage']
                                            as int?) ??
                                        0) /
                                    100,
                              ),
                              if (missing.isNotEmpty) ...[
                                const SizedBox(height: 8),
                                Text('Missing: ${missing.join(', ')}'),
                              ],
                              const SizedBox(height: 8),
                              Text(
                                'Verification: ${_profile['verificationStatus'] ?? 'pending'}',
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    AppLocalizations.of(context)!.organizationPublicCallEnabled,
                  ),
                  subtitle: Text(
                    AppLocalizations.of(context)!.organizationPublicCallHint,
                  ),
                  value: _publicCallEnabled,
                  onChanged: _profile['canEdit'] == true
                      ? (value) => setState(() => _publicCallEnabled = value)
                      : null,
                ),
                const SizedBox(height: 12),
                for (final field in _fields) ...[
                  if (field != 'logoUrl')
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: TextFormField(
                        controller: _controllers[field],
                        maxLines: field == 'description' ? 3 : 1,
                        keyboardType: field == 'contactEmail'
                            ? TextInputType.emailAddress
                            : field == 'contactPhone'
                            ? TextInputType.phone
                            : TextInputType.text,
                        decoration: InputDecoration(labelText: _label(field)),
                        enabled: _profile['canEdit'] == true,
                      ),
                    ),
                  if (field == 'logoUrl') ...[
                    if (_controllers[field]!.text.startsWith('https://'))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Image.network(
                          _controllers[field]!.text,
                          width: 96,
                          height: 96,
                          fit: BoxFit.cover,
                          errorBuilder: (_, error, stackTrace) =>
                              const Icon(Icons.image_not_supported_outlined),
                        ),
                      ),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: OutlinedButton.icon(
                        onPressed:
                            _profile['canEdit'] != true || _isUploadingLogo
                            ? null
                            : _uploadLogo,
                        icon: _isUploadingLogo
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.photo_library_outlined),
                        label: const Text('Choose organization logo'),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        'JPEG, PNG, or WebP · maximum 5 MB',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                  ],
                ],
                if (_profile['canEdit'] == true) ...[
                  const SizedBox(height: 18),
                  Text(
                    'Organization Photos & Portfolio',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'JPEG, PNG, or WebP photos · 10 MB each · Videos up to 150 MB and 3 minutes',
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _uploadCover,
                        icon: const Icon(Icons.wallpaper_outlined),
                        label: const Text('Cover image'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _uploadPhotos,
                        icon: const Icon(Icons.photo_library_outlined),
                        label: const Text('Add photos'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _uploadVideo,
                        icon: const Icon(Icons.video_library_outlined),
                        label: const Text('Add video'),
                      ),
                    ],
                  ),
                  for (final item in _providerMedia)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: item['mediaType'] == 'video'
                          ? const Icon(Icons.videocam_outlined)
                          : const Icon(Icons.image_outlined),
                      title: Text(
                        '${item['mediaType'] ?? 'photo'} · ${item['publishStatus'] ?? 'draft'}',
                      ),
                      subtitle: Text(
                        item['caption']?.toString() ??
                            item['url']?.toString() ??
                            '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            tooltip: 'Move earlier',
                            icon: const Icon(Icons.arrow_upward),
                            onPressed: () => _moveMedia(item, -1),
                          ),
                          IconButton(
                            tooltip: 'Move later',
                            icon: const Icon(Icons.arrow_downward),
                            onPressed: () => _moveMedia(item, 1),
                          ),
                          IconButton(
                            tooltip: 'Edit',
                            icon: const Icon(Icons.edit_outlined),
                            onPressed: () => _editMedia(item),
                          ),
                          IconButton(
                            tooltip: 'Publish',
                            icon: const Icon(Icons.public_outlined),
                            onPressed: () => _publishMedia(item),
                          ),
                          IconButton(
                            tooltip: 'Delete',
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => _deleteMedia(item),
                          ),
                        ],
                      ),
                    ),
                ],
                const SizedBox(height: 8),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.location_on_outlined),
                    title: Text(
                      _profile['address']?.toString().isNotEmpty == true
                          ? _profile['address'].toString()
                          : 'Office location not set',
                    ),
                    subtitle: Text(
                      _profile['latitude'] == null ||
                              _profile['longitude'] == null
                          ? 'Choose an office pin'
                          : '${_profile['latitude']}, ${_profile['longitude']}',
                    ),
                    trailing: const Icon(Icons.edit_location_alt_outlined),
                    onTap: _profile['canEdit'] == true ? _editLocation : null,
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  'Verification documents',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 6),
                const Text(
                  'Private files are available only to organization owners, administrators, and authorized reviewers.',
                ),
                for (final document in _verificationDocuments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.description_outlined),
                    title: Text(document['fileName']?.toString() ?? 'Document'),
                    subtitle: Text(
                      '${document['documentType'] ?? 'supporting_document'} · ${document['status'] ?? ''}',
                    ),
                    trailing: IconButton(
                      tooltip: 'Open secure document',
                      icon: const Icon(Icons.download_outlined),
                      onPressed: () =>
                          _openVerificationDocument(document['id'].toString()),
                    ),
                  ),
                OutlinedButton.icon(
                  onPressed: _profile['canEdit'] != true || _isUploadingDocument
                      ? null
                      : _uploadVerificationDocument,
                  icon: _isUploadingDocument
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.upload_file_outlined),
                  label: const Text('Add verification document'),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _isSaving || _profile['canEdit'] != true
                      ? null
                      : _save,
                  child: _isSaving
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Save organization profile'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _isSaving || _profile['canEdit'] != true
                      ? null
                      : _submitForReview,
                  child: const Text('Submit organization for review'),
                ),
                if (_verification.isNotEmpty) ...[
                  const SizedBox(height: 18),
                  Text(
                    'Verification history',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  for (final record in _verification)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(record['decision']?.toString() ?? ''),
                      subtitle: Text(
                        record['rejectionReason']?.toString() ?? '',
                      ),
                      trailing: Text(record['newStatus']?.toString() ?? ''),
                    ),
                ],
              ],
            ),
    );
  }

  String _label(String field) => switch (field) {
    'name' => 'Organization name',
    'contactEmail' => 'Business email',
    'contactPhone' => 'Business phone',
    'registrationNumber' => 'Registration number',
    'taxId' => 'Tax ID',
    'logoUrl' => 'Organization logo',
    'websiteUrl' => 'Website HTTPS URL',
    _ => '${field[0].toUpperCase()}${field.substring(1)}',
  };
}
