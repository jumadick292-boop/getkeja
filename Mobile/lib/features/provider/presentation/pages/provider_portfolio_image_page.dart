import 'package:flutter/material.dart';

class ProviderPortfolioImagePage extends StatelessWidget {
  const ProviderPortfolioImagePage({
    required this.url,
    this.caption,
    super.key,
  });

  final String url;
  final String? caption;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Portfolio photo')),
      body: SafeArea(
        child: ListView(
          children: [
            if (url.startsWith('https://'))
              InteractiveViewer(
                minScale: 1,
                maxScale: 4,
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  errorBuilder: (_, _, _) => const SizedBox(
                    height: 220,
                    child: Center(
                      child: Icon(Icons.broken_image_outlined, size: 48),
                    ),
                  ),
                ),
              )
            else
              const SizedBox(
                height: 220,
                child: Center(
                  child: Icon(Icons.broken_image_outlined, size: 48),
                ),
              ),
            if (caption != null && caption!.isNotEmpty)
              Padding(padding: const EdgeInsets.all(16), child: Text(caption!)),
          ],
        ),
      ),
    );
  }
}
