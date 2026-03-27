
import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';

interface SEOProps {
  title: string;
  description: string;
  canonical?: string;
  ogImage?: string;
  keywords?: string;
  schema?: object;
}

const SEO = ({ title, description, canonical, ogImage, keywords, schema }: SEOProps) => {
  useEffect(() => {
    // Update title
    document.title = title;

    // Update or create meta tags
    const updateMetaTag = (property: string, content: string, isName = false) => {
      const attribute = isName ? 'name' : 'property';
      let element = document.querySelector(`meta[${attribute}="${property}"]`) as HTMLMetaElement;
      
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, property);
        document.head.appendChild(element);
      }
      element.content = content;
    };

    // Update description
    updateMetaTag('description', description, true);
    updateMetaTag('og:description', description);
    updateMetaTag('twitter:description', description);

    // Update title tags
    updateMetaTag('og:title', title);
    updateMetaTag('twitter:title', title);
    updateMetaTag('og:site_name', 'Revent Business');

    // Update OG type
    updateMetaTag('og:type', 'website');
    updateMetaTag('og:locale', 'en_US');

    // Update Twitter card
    updateMetaTag('twitter:card', 'summary_large_image', true);

    // Update keywords if provided
    if (keywords) {
      updateMetaTag('keywords', keywords, true);
    }

    // Update canonical URL
    const fullUrl = canonical ? `${window.location.origin}${canonical}` : window.location.href;
    
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = fullUrl;
    updateMetaTag('og:url', fullUrl);

    // Update OG image
    const imageUrl = ogImage || `${window.location.origin}/assets/cardwebsite.jpg`;
    updateMetaTag('og:image', imageUrl);
    updateMetaTag('og:image:secure_url', imageUrl);
    updateMetaTag('og:image:type', 'image/jpeg');
    updateMetaTag('og:image:width', '1000');
    updateMetaTag('og:image:height', '667');
    updateMetaTag('og:image:alt', title);
    updateMetaTag('twitter:image', imageUrl);

    // Add schema to head
    if (schema) {
      // Update the existing schema script or create a new one
      let schemaScript = document.getElementById('schema-org') as HTMLScriptElement;
      if (!schemaScript) {
        schemaScript = document.createElement('script');
        schemaScript.id = 'schema-org';
        schemaScript.type = 'application/ld+json';
        document.head.appendChild(schemaScript);
      }
      schemaScript.textContent = JSON.stringify(schema, null, 2);
    }

    // Clean up function to prevent memory leaks
    return () => {
      // We don't remove tags on cleanup to avoid flickering
    };
  }, [title, description, canonical, ogImage, keywords, schema]);

  return null;
};

export default SEO;
