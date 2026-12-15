using System.Globalization;
using Brand.Core.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Skybrud.Umbraco.Redirects.Services;
using Umbraco.Cms.Core.Dictionary;
using Umbraco.Cms.Core.Models.DeliveryApi;
using Umbraco.Cms.Core.Models.PublishedContent;
using Umbraco.Cms.Core.Services;
using Umbraco.Cms.Infrastructure.DeliveryApi;
using Umbraco.Cms.Web.Common;

namespace Brand.Core.Api;

public sealed record SiteResponse(
    string Culture,
    string SiteName,
    IApiMediaWithCrops HeaderLogo,
    IApiMediaWithCrops FooterLogo,
    IReadOnlyList<NavItem> Navigation
);

public sealed record RedirectResponse(string Destination, bool Permanent);

// Site-wide data the front end fetches once, caches, and keeps in its root layout
// context. Culture follows the Delivery API convention: the Accept-Language header,
// falling back to the default language.
[ApiController]
[Route("api/site")]
public sealed class SiteController(
    UmbracoHelper umbracoHelper,
    INavigationService navigationService,
    IApiMediaWithCropsBuilder mediaBuilder,
    ICultureDictionaryFactory dictionaryFactory,
    ILanguageService languageService,
    IVariationContextAccessor variationContextAccessor,
    IRedirectsService redirectsService
) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SiteResponse>> Get()
    {
        await UseRequestCulture();

        var root = umbracoHelper.ContentAtRoot().OfType<Models.HomePage>().FirstOrDefault();
        if (root is null)
        {
            return NotFound();
        }

        return new SiteResponse(
            Culture: CultureInfo.CurrentUICulture.Name,
            SiteName: string.IsNullOrEmpty(root.SiteName) ? root.Name : root.SiteName,
            HeaderLogo: root.HeaderLogo is null ? null : mediaBuilder.Build(root.HeaderLogo),
            FooterLogo: root.FooterLogo is null ? null : mediaBuilder.Build(root.FooterLogo),
            Navigation: navigationService.GetTopNavigation(root)
        );
    }

    // One namespace per call: the direct children of the dictionary item `ns`
    // (e.g. `Common` returns `Common.ReadMore`, `Common.Home`, ...), keyed by full
    // ItemKey. The front end requests only the namespaces a page actually renders.
    [HttpGet("dictionary/{ns}")]
    public async Task<ActionResult<IDictionary<string, string>>> Dictionary(string ns)
    {
        await UseRequestCulture();
        return Ok(dictionaryFactory.CreateDictionary().GetChildren(ns));
    }

    // Editor-managed Skybrud redirects. The Delivery API already answers renamed/moved
    // pages with a 301 (URL tracker), so the front end calls this only after a 404.
    [HttpGet("redirect")]
    public ActionResult<RedirectResponse> GetRedirect(string path)
    {
        // Only site-relative paths: "//host" would make the Uri below point off-site.
        if (string.IsNullOrEmpty(path) || !path.StartsWith('/') || path.StartsWith("//"))
        {
            return BadRequest();
        }

        // shortcut: matches global and domain-less redirects only, because Request.Host is
        // Umbraco's internal host, not the public one; pass the public host once sites get domains.
        var uri = new Uri(new Uri($"{Request.Scheme}://{Request.Host}"), path);
        var redirect = redirectsService.GetRedirectByUri(uri);
        return redirect is null
            ? NotFound()
            : new RedirectResponse(
                redirectsService.GetDestinationUrl(redirect, uri),
                redirect.IsPermanent
            );
    }

    private async Task UseRequestCulture()
    {
        var requested = Request
            .GetTypedHeaders()
            .AcceptLanguage.OrderByDescending(l => l.Quality ?? 1)
            .Select(l => l.Value.Value)
            .FirstOrDefault();
        // Unknown or wildcard values fall back instead of throwing on GetCultureInfo.
        var culture =
            requested is not null && await languageService.GetAsync(requested) is not null
                ? requested
                : await languageService.GetDefaultIsoCodeAsync();

        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(culture);
        variationContextAccessor.VariationContext = new VariationContext(culture);
    }
}
