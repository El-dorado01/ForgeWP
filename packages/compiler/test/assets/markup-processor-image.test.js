import { describe, it, expect } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';

describe('Markup Processor — WpImage Transpilation', () => {
  it('transpiles attachment ID with priority (fetchpriority="high", loading="eager")', () => {
    const input = '<forgewp-image data-id="101" data-size="large" data-class-name="hero-img" data-alt="Hero Image" data-priority="true" data-sizes="(max-width: 768px) 100vw, 50vw"></forgewp-image>';
    const output = processMarkup(input);

    expect(output).toContain("wp_get_attachment_image( 101, 'large', false");
    expect(output).toContain("'class' => 'hero-img'");
    expect(output).toContain("'alt' => 'Hero Image'");
    expect(output).toContain("'sizes' => '(max-width: 768px) 100vw, 50vw'");
    expect(output).toContain("'fetchpriority' => 'high'");
    expect(output).toContain("'loading' => 'eager'");
  });

  it('transpiles featuredImage with standard lazy loading and async decoding', () => {
    const input = '<forgewp-image data-field="featuredImage" data-size="medium" data-class-name="post-thumb" data-alt="Post Thumbnail" data-loading="lazy" data-decoding="async"></forgewp-image>';
    const output = processMarkup(input);

    expect(output).toContain("wp_get_attachment_image( get_post_thumbnail_id( get_the_ID() ), 'medium', false");
    expect(output).toContain("'class' => 'post-thumb'");
    expect(output).toContain("'loading' => 'lazy'");
    expect(output).toContain("'decoding' => 'async'");
  });

  it('transpiles local static image paths to get_theme_file_uri', () => {
    const input = '<forgewp-image data-src="/assets/images/logo.png" data-class-name="site-logo" data-alt="Brand Logo" data-width="200" data-height="50"></forgewp-image>';
    const output = processMarkup(input);

    expect(output).toContain("get_theme_file_uri( 'assets/images/logo.png' )");
    expect(output).toContain('class="site-logo"');
    expect(output).toContain('alt="Brand Logo"');
    expect(output).toContain('width="200"');
    expect(output).toContain('height="50"');
  });

  it('attaches optimized responsive variants and intrinsic dimensions to local images', () => {
    const assetGraph = {
      getAsset: (src) =>
        src === '/assets/images/hero.png'
          ? {
              classification: 'local-static',
              variants: [
                {
                  width: 480,
                  publicUrl: 'assets/images/hero-480w.webp',
                },
                {
                  width: 960,
                  publicUrl: 'assets/images/hero-960w.webp',
                },
              ],
              sizes: '(max-width: 1024px) 100vw, 50vw',
              width: 1200,
              height: 800,
            }
          : null,
    };

    const output = processMarkup(
      '<forgewp-image data-src="/assets/images/hero.png" data-alt="Hero" />',
      'theme',
      null,
      assetGraph,
    );

    expect(output).toContain('srcset="<?php echo esc_url( get_theme_file_uri( \'assets/images/hero-480w.webp\' ) ); ?> 480w,');
    expect(output).toContain("get_theme_file_uri( 'assets/images/hero-960w.webp' )");
    expect(output).toContain('sizes="(max-width: 1024px) 100vw, 50vw"');
    expect(output).toContain('width="1200"');
    expect(output).toContain('height="800"');
  });

  it('rewrites local img and preload-link urls to the theme file, and leaves routes alone', () => {
    const output = processMarkup(
      '<img src="/Logo_DICON-removebg-preview.png" alt="DICON"><link rel="preload" href="/Logo_DICON-removebg-preview.png" as="image"><a href="/events">Events</a><link rel="stylesheet" href="/assets/app.css">',
    );

    expect(output).toContain("get_theme_file_uri( 'Logo_DICON-removebg-preview.png' )");
    expect(output.match(/get_theme_file_uri\( 'Logo_DICON-removebg-preview.png' \)/g)).toHaveLength(2);
    expect(output).toContain('href="/events"');
    expect(output).toContain('href="/assets/app.css"');
    expect(output).not.toContain('src="/Logo_DICON-removebg-preview.png"');
  });

  it('rewrites public PDF asset links to the theme file but leaves media-library URLs alone', () => {
    const output = processMarkup(
      '<a href="/assets/client-assets/preview.pdf">Preview</a><a href="/wp-content/uploads/preview.pdf">Uploaded preview</a>',
    );

    expect(output).toContain(
      "href=\"<?php echo esc_url( get_theme_file_uri( 'assets/client-assets/preview.pdf' ) ); ?>\"",
    );
    expect(output).toContain('href="/wp-content/uploads/preview.pdf"');
  });

  it('transpiles external URLs with decoding="async"', () => {
    const input = '<forgewp-image data-src="https://images.unsplash.com/photo-test" data-class-name="external-photo" data-alt="External Photo" data-width="800" data-height="600"></forgewp-image>';
    const output = processMarkup(input);

    expect(output).toContain('src="https://images.unsplash.com/photo-test"');
    expect(output).toContain('class="external-photo"');
    expect(output).toContain('alt="External Photo"');
    expect(output).toContain('width="800"');
    expect(output).toContain('height="600"');
    expect(output).toContain('decoding="async"');
  });
});

describe('Markup Processor — alt text of theme images', () => {
  it('keeps an empty alt, so screen readers skip a decorative image', () => {
    const output = processMarkup('<forgewp-image data-src="/assets/logo.svg"></forgewp-image>');
    expect(output).toContain('alt=""');
  });
});
