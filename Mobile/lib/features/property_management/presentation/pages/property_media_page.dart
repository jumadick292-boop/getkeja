library features.property_management.presentation.pages.property_media_page;

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class PropertyMediaPage extends ConsumerStatefulWidget {
  const PropertyMediaPage({super.key, required this.propertyId});

  final String propertyId;

  @override
  ConsumerState<PropertyMediaPage> createState() => _PropertyMediaPageState();
}

class _PropertyMediaPageState extends ConsumerState<PropertyMediaPage> {
  final List<File> _pickedImages = <File>[];
  File? _pickedVideo;
  bool _uploading = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref
          .read(propertyNotifierProvider.notifier)
          .loadPropertyMedia(widget.propertyId);
    });
  }

  Future<void> _pickImages() async {
    final l10n = AppLocalizations.of(context)!;
    final existingImageCount = ref
        .read(mediaProvider)
        .where((media) => media.isImage)
        .length;
    final available = 5 - existingImageCount - _pickedImages.length;
    if (available <= 0) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.maxImages)));
      return;
    }
    final picker = ImagePicker();
    final files = await picker.pickMultiImage(
      maxWidth: 2048,
      maxHeight: 2048,
      imageQuality: 85,
    );
    if (!mounted) return;
    setState(() {
      _pickedImages.addAll(files.take(available).map((e) => File(e.path)));
    });
  }

  Future<void> _pickVideo() async {
    final picker = ImagePicker();
    final file = await picker.pickVideo(
      source: ImageSource.gallery,
      maxDuration: const Duration(seconds: 60),
    );
    if (!mounted) return;
    if (file != null) setState(() => _pickedVideo = File(file.path));
  }

  void _removePickedImage(int index) {
    setState(() => _pickedImages.removeAt(index));
  }

  void _removePickedVideo() {
    setState(() => _pickedVideo = null);
  }

  Future<void> _upload() async {
    final l10n = AppLocalizations.of(context)!;
    if (_pickedImages.isEmpty && _pickedVideo == null) return;
    setState(() => _uploading = true);
    try {
      final imagePaths = _pickedImages.map((f) => f.path).toList();
      if (imagePaths.isNotEmpty) {
        await ref
            .read(propertyNotifierProvider.notifier)
            .uploadPropertyImages(
              propertyId: widget.propertyId,
              filePaths: imagePaths,
            );
        if (mounted) setState(() => _pickedImages.clear());
      }
      if (_pickedVideo != null) {
        await ref
            .read(propertyNotifierProvider.notifier)
            .uploadPropertyVideo(
              propertyId: widget.propertyId,
              filePath: _pickedVideo!.path,
            );
      }
      if (mounted) {
        setState(() {
          _pickedVideo = null;
        });
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.uploadFailed(error.toString()))),
        );
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _setCover(String mediaId) async {
    final l10n = AppLocalizations.of(context)!;
    try {
      await ref
          .read(propertyNotifierProvider.notifier)
          .updatePropertyMedia(
            propertyId: widget.propertyId,
            mediaId: mediaId,
            cover: true,
          );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.setCoverFailed(error.toString()))),
        );
      }
    }
  }

  Future<void> _moveImage(String mediaId, int direction) async {
    final l10n = AppLocalizations.of(context)!;
    final images =
        ref.read(mediaProvider).where((item) => item.isImage).toList()
          ..sort((left, right) => left.sortOrder.compareTo(right.sortOrder));
    final currentIndex = images.indexWhere((item) => item.id == mediaId);
    final nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= images.length) return;

    final current = images[currentIndex];
    final next = images[nextIndex];
    try {
      final notifier = ref.read(propertyNotifierProvider.notifier);
      await notifier.updatePropertyMedia(
        propertyId: widget.propertyId,
        mediaId: current.id,
        sortOrder: next.sortOrder,
      );
      await notifier.updatePropertyMedia(
        propertyId: widget.propertyId,
        mediaId: next.id,
        sortOrder: current.sortOrder,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.reorderFailed(error.toString()))),
        );
      }
    }
  }

  Future<void> _deleteMedia(String mediaId) async {
    final l10n = AppLocalizations.of(context)!;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l10n.deleteMediaTitle),
        content: Text(l10n.deleteMediaConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(l10n.delete),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ref
          .read(propertyNotifierProvider.notifier)
          .deletePropertyMedia(propertyId: widget.propertyId, mediaId: mediaId);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.deleteFailed(error.toString()))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final media = ref.watch(mediaProvider);
    final images = media.where((m) => m.isImage).toList()
      ..sort((left, right) => left.sortOrder.compareTo(right.sortOrder));
    final videos = media.where((m) => m.isVideo).toList();

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.propertyMedia),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref
                .read(propertyNotifierProvider.notifier)
                .loadPropertyMedia(widget.propertyId),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: AppSpacing.screenPadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${images.length} of 5 photos uploaded',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    images.length < 2
                        ? 'Upload ${2 - images.length} more photo${2 - images.length == 1 ? '' : 's'} to publish this listing.'
                        : 'Publication requirement met. You can add ${5 - images.length} more.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            // Pending selection
            if (_pickedImages.isNotEmpty || _pickedVideo != null)
              Padding(
                padding: AppSpacing.screenPadding,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      l10n.readyToUpload,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ..._pickedImages.asMap().entries.map((entry) {
                          final index = entry.key;
                          final file = entry.value;
                          return Stack(
                            children: [
                              Image.file(
                                file,
                                width: 90,
                                height: 90,
                                fit: BoxFit.cover,
                              ),
                              Positioned(
                                right: 0,
                                top: 0,
                                child: IconButton(
                                  icon: const Icon(
                                    Icons.close,
                                    color: Colors.white,
                                  ),
                                  constraints: const BoxConstraints(),
                                  padding: EdgeInsets.zero,
                                  onPressed: () => _removePickedImage(index),
                                ),
                              ),
                            ],
                          );
                        }),
                        if (_pickedVideo != null)
                          Stack(
                            children: [
                              Container(
                                width: 120,
                                height: 90,
                                color: Colors.grey[800],
                                child: const Center(
                                  child: Icon(
                                    Icons.videocam,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                              Positioned(
                                right: 0,
                                top: 0,
                                child: IconButton(
                                  icon: const Icon(
                                    Icons.close,
                                    color: Colors.white,
                                  ),
                                  constraints: const BoxConstraints(),
                                  padding: EdgeInsets.zero,
                                  onPressed: _removePickedVideo,
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        OutlinedButton.icon(
                          onPressed: _uploading ? null : _pickImages,
                          icon: const Icon(Icons.add_photo_alternate),
                          label: Text(l10n.addMoreImages),
                        ),
                        const SizedBox(width: 8),
                        if (_pickedVideo == null)
                          OutlinedButton.icon(
                            onPressed: _uploading ? null : _pickVideo,
                            icon: const Icon(Icons.videocam),
                            label: Text(l10n.addVideo),
                          ),
                        const Spacer(),
                        FilledButton(
                          onPressed: _uploading ? null : _upload,
                          child: _uploading
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : Text(l10n.upload),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            Expanded(
              child: media.isEmpty
                  ? Center(child: Text(l10n.noMediaYet))
                  : ListView(
                      padding: AppSpacing.screenPadding,
                      children: [
                        if (images.isNotEmpty) ...[
                          SectionTitle(title: l10n.imagesLabel),
                          const SizedBox(height: 8),
                          ...images.map(
                            (m) => _MediaItem(
                              media: m,
                              isCover: m.cover,
                              onSetCover: () => _setCover(m.id),
                              onDelete: () => _deleteMedia(m.id),
                              onMoveUp: () => _moveImage(m.id, -1),
                              onMoveDown: () => _moveImage(m.id, 1),
                            ),
                          ),
                        ],
                        if (videos.isNotEmpty) ...[
                          SectionTitle(title: l10n.walkthroughVideo),
                          const SizedBox(height: 8),
                          ...videos.map(
                            (m) => _MediaItem(
                              media: m,
                              isCover: false,
                              onSetCover: () {},
                              onDelete: () => _deleteMedia(m.id),
                            ),
                          ),
                        ],
                      ],
                    ),
            ),
          ],
        ),
      ),
      floatingActionButton: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          FloatingActionButton(
            heroTag: 'add-images',
            onPressed: _uploading ? null : _pickImages,
            child: const Icon(Icons.add_photo_alternate),
          ),
          const SizedBox(height: 12),
          if (_pickedVideo == null)
            FloatingActionButton(
              heroTag: 'add-video',
              onPressed: _uploading ? null : _pickVideo,
              child: const Icon(Icons.videocam),
            ),
        ],
      ),
    );
  }
}

class _MediaItem extends StatelessWidget {
  const _MediaItem({
    required this.media,
    required this.isCover,
    required this.onSetCover,
    required this.onDelete,
    this.onMoveUp,
    this.onMoveDown,
  });

  final PropertyMedia media;
  final bool isCover;
  final VoidCallback onSetCover;
  final VoidCallback onDelete;
  final VoidCallback? onMoveUp;
  final VoidCallback? onMoveDown;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Card(
      child: ListTile(
        leading: media.isImage
            ? Image.network(
                media.url,
                width: 56,
                height: 56,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const Icon(Icons.broken_image),
              )
            : const Icon(Icons.videocam, size: 40),
        title: Text(media.isImage ? l10n.propertyImage : l10n.walkthroughVideo),
        subtitle: Text(
          '${media.type.toUpperCase()} · ${media.fileSizeBytes != null ? '${(media.fileSizeBytes! / 1024).toStringAsFixed(1)} KB' : l10n.unknownSize}'
          '${media.isVideo && media.durationSeconds != null ? ' · ${media.durationSeconds}s' : ''}',
        ),
        trailing: Wrap(
          spacing: 8,
          children: [
            if (media.isImage && onMoveUp != null)
              IconButton(
                icon: const Icon(Icons.arrow_upward),
                tooltip: l10n.moveEarlier,
                onPressed: onMoveUp,
              ),
            if (media.isImage && onMoveDown != null)
              IconButton(
                icon: const Icon(Icons.arrow_downward),
                tooltip: l10n.moveLater,
                onPressed: onMoveDown,
              ),
            if (media.isImage && !isCover)
              IconButton(
                icon: const Icon(Icons.image_aspect_ratio),
                tooltip: l10n.setAsCover,
                onPressed: onSetCover,
              ),
            if (media.isImage && isCover)
              const Icon(Icons.image, color: Colors.amber),
            IconButton(
              icon: const Icon(Icons.delete_outline, color: Colors.red),
              tooltip: l10n.delete,
              onPressed: onDelete,
            ),
          ],
        ),
      ),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
      ),
    );
  }
}
