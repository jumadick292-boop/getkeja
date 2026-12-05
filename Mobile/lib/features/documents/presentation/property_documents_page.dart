import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:file_picker/file_picker.dart';
import 'package:get_keja_mobile/features/documents/data/document_remote_datasource.dart';
import 'package:get_keja_mobile/features/documents/presentation/document_state.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';
import 'package:url_launcher/url_launcher.dart';

class PropertyDocumentsPage extends ConsumerStatefulWidget {
  const PropertyDocumentsPage({
    required this.propertyId,
    this.tenancyId,
    this.allowManagement = true,
    super.key,
  });

  final String propertyId;
  final String? tenancyId;
  final bool allowManagement;

  @override
  ConsumerState<PropertyDocumentsPage> createState() =>
      _PropertyDocumentsPageState();
}

class _PropertyDocumentsPageState extends ConsumerState<PropertyDocumentsPage> {
  final TextEditingController _title = TextEditingController();
  final TextEditingController _fileUrl = TextEditingController();
  String _type = 'lease_agreement';
  bool _uploading = false;

  @override
  void dispose() {
    _title.dispose();
    _fileUrl.dispose();
    super.dispose();
  }

  void _refresh() {
    ref.invalidate(propertyDocumentsProvider(widget.propertyId));
    if (widget.tenancyId != null) {
      ref.invalidate(tenancyDocumentsProvider(widget.tenancyId!));
    }
  }

  Future<void> _createDocument() async {
    if (_title.text.trim().isEmpty || _fileUrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Title and file URL are required')),
      );
      return;
    }
    setState(() => _uploading = true);
    try {
      await ref.read(documentRemoteDataSourceProvider).create(
            propertyId: widget.propertyId,
            tenancyId: widget.tenancyId,
            title: _title.text.trim(),
            type: _type,
            fileUrl: _fileUrl.text.trim(),
          );
      if (!mounted) return;
      _title.clear();
      _fileUrl.clear();
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Document metadata saved')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to save document: $error')),
      );
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _delete(String documentId) async {
    try {
      await ref.read(documentRemoteDataSourceProvider).deleteDocument(documentId);
      _refresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Document deleted')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to delete document: $error')),
      );
    }
  }

  Future<void> _open(String documentId) async {
    try {
      final url = await ref
          .read(documentRemoteDataSourceProvider)
          .signedUrl(documentId);
      final uri = Uri.tryParse(url);
      if (uri == null || !await launchUrl(uri)) {
        throw Exception('Unable to open signed document');
      }
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to preview document: $error')),
      );
    }
  }

  Future<void> _uploadTenantDocument() async {
    if (widget.tenancyId == null) return;
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    );
    if (files.isEmpty) return;
    final picked = files.first;
    final path = picked.path;
    if (path == null) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not read the selected file')),
        );
      }
      return;
    }
    final ext = (picked.extension ?? '').toLowerCase();
    const mime = <String, String>{
      'pdf': 'application/pdf',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'webp': 'image/webp',
    };
    setState(() => _uploading = true);
    try {
      await ref.read(tenantLifecycleRemoteDataSourceProvider).uploadDocument(
            filePath: path,
            fileName: picked.name,
            mimeType: mime[ext] ?? 'application/octet-stream',
            title: picked.name,
            category: 'other',
          );
      _refresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Document uploaded')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Upload failed: $error')),
      );
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final documents = widget.tenancyId == null
        ? ref.watch(propertyDocumentsProvider(widget.propertyId))
        : ref.watch(tenancyDocumentsProvider(widget.tenancyId!));

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.tenancyId == null ? 'Property Documents' : 'Tenancy Documents'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: _refresh,
          ),
        ],
      ),
      body: documents.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.lock_outline, size: 64, color: Colors.orange),
              const SizedBox(height: 12),
              const Text('Documents unavailable or unauthorized'),
              Text('$error', textAlign: TextAlign.center),
              OutlinedButton(
                onPressed: _refresh,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
        data: (items) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (!widget.allowManagement && widget.tenancyId != null)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.upload_file),
                  title: const Text('Upload a document'),
                  subtitle: const Text('PDF, JPG, PNG or WebP up to 10 MB'),
                  trailing: _uploading
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.add),
                  onTap: _uploading ? null : _uploadTenantDocument,
                ),
              ),
            if (widget.allowManagement)
              Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Add document metadata',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _title,
                      decoration: const InputDecoration(
                        labelText: 'Document title',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _fileUrl,
                      decoration: const InputDecoration(
                        labelText: 'Authorized file URL',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue: _type,
                      decoration: const InputDecoration(
                        labelText: 'Document category',
                        border: OutlineInputBorder(),
                      ),
                      items: const [
                        'lease_agreement',
                        'rent_receipt',
                        'inspection_report',
                        'maintenance_request',
                        'notice',
                        'correspondence',
                        'id_document',
                        'reference_letter',
                        'bank_statement',
                        'insurance',
                        'other',
                      ].map((value) => DropdownMenuItem(value: value, child: Text(value))).toList(),
                      onChanged: (value) {
                        if (value != null) setState(() => _type = value);
                      },
                    ),
                    const SizedBox(height: 8),
                    FilledButton(
                      onPressed: _uploading ? null : _createDocument,
                      child: _uploading
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('Save document'),
                    ),
                  ],
                ),
              ),
              ),
            const SizedBox(height: 16),
            if (items.isEmpty)
              const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('No authorized documents'),
                ),
              )
            else
              ...items.map(
                (item) => Card(
                  child: ListTile(
                    leading: const Icon(Icons.description_outlined),
                    title: Text('${item['title'] ?? 'Document'}'),
                    subtitle: Text(
                      '${item['category'] ?? item['type'] ?? 'other'}'
                      '${item['uploadedAt'] == null ? '' : ' • ${item['uploadedAt']}'}',
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: 'Preview',
                          icon: const Icon(Icons.open_in_new),
                          onPressed: () => _open('${item['id']}'),
                        ),
                        if (widget.allowManagement)
                          IconButton(
                            tooltip: 'Delete',
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => _delete('${item['id']}'),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
