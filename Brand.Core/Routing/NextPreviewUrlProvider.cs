using Microsoft.Extensions.Configuration;
using Umbraco.Cms.Core.Models;
using Umbraco.Cms.Core.Models.PublishedContent;
using Umbraco.Cms.Core.Routing;

namespace Brand.Core.Routing;

// Points the backoffice "Preview" button at the Next.js draft route. Next checks the
// secret, turns on draft mode, looks the item up by key with the Delivery API's
// Preview header and redirects to its route. Published URLs stay with the default
// providers.
public sealed class NextPreviewUrlProvider(IConfiguration configuration) : IUrlProvider
{
    public string Alias => "next-preview";

    public UrlInfo GetUrl(IPublishedContent content, UrlMode mode, string culture, Uri current) =>
        null;

    public IEnumerable<UrlInfo> GetOtherUrls(int id, Uri current) => [];

    public Task<UrlInfo> GetPreviewUrlAsync(IContent content, string culture, string segment)
    {
        var siteUrl = configuration["Headless:SiteUrl"];
        var secret = configuration["Headless:Secret"];
        if (string.IsNullOrEmpty(siteUrl) || string.IsNullOrEmpty(secret))
        {
            return Task.FromResult<UrlInfo>(null);
        }

        var query = $"secret={Uri.EscapeDataString(secret)}&id={content.Key}";
        if (!string.IsNullOrEmpty(culture))
        {
            query += $"&culture={Uri.EscapeDataString(culture)}";
        }

        var uri = new Uri($"{siteUrl.TrimEnd('/')}/api/draft?{query}");
        return Task.FromResult(UrlInfo.FromUri(uri, Alias, culture, isExternal: true));
    }
}
