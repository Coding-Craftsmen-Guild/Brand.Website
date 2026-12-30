using Brand.Core.Compositions.GlobalSettings;
using Brand.Core.Models;
using Microsoft.AspNetCore.Mvc;
using Umbraco.Cms.Core.Models;
using Umbraco.Cms.Web.Common;

namespace Brand.Core.Compositions.Footer;

public sealed record FooterViewModel(
    MediaWithCrops Logo,
    PrivacyLink Privacy,
    bool HasCookieSettings
);

public sealed class FooterViewComponent(UmbracoHelper umbracoHelper) : ViewComponent
{
    public IViewComponentResult Invoke()
    {
        var root = umbracoHelper.ContentAtRoot().OfType<IFooter>().FirstOrDefault();

        var settings = umbracoHelper.ContentAtRoot().OfType<IGlobalSettings>().FirstOrDefault();

        // root is null on a fresh install, before any content exists
        var vm = new FooterViewModel(
            Logo: root?.FooterLogo,
            Privacy: PrivacyLink.From(settings),
            // Nothing to settle on a site that measures nothing.
            HasCookieSettings: !string.IsNullOrWhiteSpace(settings?.GoogleAnalyticsId)
        );

        return View(vm);
    }
}
