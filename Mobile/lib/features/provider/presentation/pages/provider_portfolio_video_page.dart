import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:video_player/video_player.dart';

class ProviderPortfolioVideoPage extends StatefulWidget {
  const ProviderPortfolioVideoPage({
    required this.url,
    this.caption,
    super.key,
  });

  final String url;
  final String? caption;

  @override
  State<ProviderPortfolioVideoPage> createState() =>
      _ProviderPortfolioVideoPageState();
}

class _ProviderPortfolioVideoPageState
    extends State<ProviderPortfolioVideoPage> {
  VideoPlayerController? _controller;
  Object? _error;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    _initialize();
  }

  Future<void> _initialize() async {
    final controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    _controller = controller;
    try {
      await controller.initialize();
      await controller.setLooping(false);
      if (!mounted) return;
      setState(() {
        _initialized = true;
        _error = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error);
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  Future<void> _toggleFullscreen() async {
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    await SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
      DeviceOrientation.portraitUp,
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return Scaffold(
      appBar: AppBar(title: const Text('Portfolio video')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'This video could not be played.',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      const Text('Check your connection and try again.'),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () {
                          setState(() {
                            _error = null;
                            _initialized = false;
                          });
                          _controller?.dispose();
                          _initialize();
                        },
                        icon: const Icon(Icons.refresh),
                        label: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              )
            else if (!_initialized || controller == null)
              const SizedBox(
                height: 220,
                child: Center(child: CircularProgressIndicator()),
              )
            else
              AspectRatio(
                aspectRatio: controller.value.aspectRatio,
                child: Stack(
                  alignment: Alignment.bottomCenter,
                  children: [
                    VideoPlayer(controller),
                    VideoProgressIndicator(controller, allowScrubbing: true),
                  ],
                ),
              ),
            if (_initialized && controller != null) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                children: [
                  FilledButton.icon(
                    onPressed: () {
                      controller.value.isPlaying
                          ? controller.pause()
                          : controller.play();
                      setState(() {});
                    },
                    icon: Icon(
                      controller.value.isPlaying
                          ? Icons.pause
                          : Icons.play_arrow,
                    ),
                    label: Text(controller.value.isPlaying ? 'Pause' : 'Play'),
                  ),
                  OutlinedButton.icon(
                    onPressed: _toggleFullscreen,
                    icon: const Icon(Icons.fullscreen),
                    label: const Text('Fullscreen'),
                  ),
                ],
              ),
            ],
            if (widget.caption != null && widget.caption!.isNotEmpty) ...[
              const SizedBox(height: 16),
              Text(widget.caption!),
            ],
          ],
        ),
      ),
    );
  }
}
