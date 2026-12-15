using Brand.Core.Models;
using Umbraco.Cms.Core.DeliveryApi;
using Umbraco.Cms.Core.Models.PublishedContent;
using Umbraco.Cms.Core.Services.Navigation;
using Umbraco.Cms.Web.Common;
using Umbraco.Extensions;

namespace Brand.Core.Services;

public sealed record NavItem(Guid Id, string Label, string Path);

public interface INavigationService
{
    IReadOnlyList<NavItem> GetTopNavigation(Models.HomePage root);
}

// Active state is not computed here: the response is cached once for the whole site
// by the front end, which marks the active item from its own pathname.
public sealed class NavigationService(
    UmbracoHelper umbracoHelper,
    IDocumentNavigationQueryService navigationQueryService,
    IApiContentRouteBuilder routeBuilder
) : INavigationService
{
    // The design's navigation is a single flat row: the site root plus its immediate
    // children. Deeper pages highlight their section rather than opening a submenu.
    public IReadOnlyList<NavItem> GetTopNavigation(Models.HomePage root)
    {
        var items = new List<NavItem> { ToItem(root) };

        if (
            root.HideChildrenFromNavigation
            || !navigationQueryService.TryGetChildrenKeys(root.Key, out var childKeys)
        )
        {
            return items;
        }

        items.AddRange(
            childKeys
                .Select(umbracoHelper.Content)
                .OfType<Page>()
                .Where(page => page.IsPublished() && !page.HideFromNavigation)
                .Select(ToItem)
        );

        return items;
    }

    // Paths come from the Delivery API route builder so they match the `route.path`
    // the front end resolves pages by.
    private NavItem ToItem(IPublishedContent page) =>
        new(page.Key, page.Name, routeBuilder.Build(page)?.Path ?? page.Url());
}
