using Brand.Core.Compositions.GlobalSettings;
using Brand.Core.Models;
using Microsoft.AspNetCore.Mvc;
using Umbraco.Cms.Web.Common;
using Umbraco.Extensions;

namespace Brand.Core.Compositions.Analytics;

public sealed record AnalyticsViewModel(
    string MeasurementId,
    string PrivacyUrl,
    string PrivacyLabel
)
{
    // Consent has to be informed, so the bar needs a policy to point at as much as it needs
    // an id. Missing either, nothing is rendered and nothing is measured.
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(MeasurementId) && !string.IsNullOrWhiteSpace(PrivacyUrl);
}

// The cookie bar, and Google Analytics behind it.
//
// Site-wide chrome invoked by the layout with no arguments, so it resolves GlobalSettings
// itself the way Header and Footer do — which is what puts it under
// Compositions/ rather than Components/UI/, even though it has no doctype of its own.
//
// The measurement id is editor content rather than deploy configuration: it is the kind of
// thing that gets changed once, by whoever is looking at the analytics, and making it a
// Global Settings field means that does not need a redeploy. The property is
// `Variations: Nothing`, so every culture reports into the same property.
public sealed class AnalyticsViewComponent(UmbracoHelper umbracoHelper) : ViewComponent
{
    public IViewComponentResult Invoke()
    {
        var root = umbracoHelper.ContentAtRoot().OfType<IGlobalSettings>().FirstOrDefault();
        var privacy = PrivacyLink.From(root);

        return View(
            new AnalyticsViewModel(
                MeasurementId: root?.GoogleAnalyticsId?.Trim(),
                PrivacyUrl: privacy?.Url,
                PrivacyLabel: privacy?.Name
            )
        );
    }
}
