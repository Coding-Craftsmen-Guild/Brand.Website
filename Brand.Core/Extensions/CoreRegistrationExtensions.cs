using Brand.Core.Localization;
using Brand.Core.Media;
using Brand.Core.Notifications;
using Brand.Core.Routing;
using Brand.Core.Services;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Localization;
using Umbraco.Cms.Core.Notifications;

namespace Brand.Core.Extensions;

public static class CoreRegistrationExtensions
{
    public static IUmbracoBuilder RegisterCore(this IUmbracoBuilder builder)
    {
        // Navigation is derived from the content tree — nothing to author, and moving a
        // page updates both the nav and its breadcrumb trail.
        builder.Services.AddScoped<INavigationService, NavigationService>();

        // Localization read layer: one dictionary-backed IStringLocalizer shared by
        // DataAnnotations (via the factory), ILocalizer (C#) and @Html.T (Razor).
        builder.Services.AddSingleton<DictionaryStringLocalizer>();
        builder.Services.AddSingleton<IStringLocalizerFactory, DictionaryStringLocalizerFactory>();
        builder.Services.AddSingleton<IStringLocalizer>(sp =>
            sp.GetRequiredService<DictionaryStringLocalizer>()
        );
        builder.Services.AddSingleton<ILocalizer, Localizer>();

        // Headless front end: publish-driven cache revalidation and backoffice preview.
        builder.Services.AddHttpClient();
        builder.Services.AddSingleton<IRevalidationService, RevalidationService>();
        builder
            .AddNotificationHandler<
                ContentCacheRefresherNotification,
                RevalidateOnCacheRefreshHandler
            >()
            .AddNotificationHandler<
                MediaCacheRefresherNotification,
                RevalidateOnCacheRefreshHandler
            >()
            .AddNotificationHandler<
                DictionaryItemSavedNotification,
                RevalidateOnCacheRefreshHandler
            >()
            .AddNotificationHandler<
                DictionaryItemDeletedNotification,
                RevalidateOnCacheRefreshHandler
            >()
            .AddNotificationHandler<
                DictionaryItemMovedNotification,
                RevalidateOnCacheRefreshHandler
            >();
        builder.UrlProviders().Insert<NextPreviewUrlProvider>();

        WebpImageUrlGenerator.Register(builder.Services);

        // Route DataAnnotations text ([Display(Name)], ErrorMessage) through the
        // dictionary-backed factory. AddDataAnnotationsLocalization registers the
        // localization metadata provider that consumes DataAnnotationLocalizerProvider;
        // AddControllersWithViews is idempotent (Umbraco already added MVC, this
        // augments the existing builder rather than duplicating it).
        builder
            .Services.AddControllersWithViews()
            .AddDataAnnotationsLocalization(o =>
                o.DataAnnotationLocalizerProvider = (type, factory) => factory.Create(type)
            );

        return builder;
    }
}
