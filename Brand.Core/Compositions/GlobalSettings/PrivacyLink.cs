using Brand.Core.Models;
using Umbraco.Extensions;

namespace Brand.Core.Compositions.GlobalSettings;

// The privacy page as the footer and the cookie bar link to it, or null when none is
// picked or it is not published in the language being read.
public sealed record PrivacyLink(string Name, string Url)
{
    public static PrivacyLink From(IGlobalSettings settings) =>
        settings?.PrivacyPage is { } page && page.IsPublished()
            ? new PrivacyLink(page.Name, page.Url())
            : null;
}
