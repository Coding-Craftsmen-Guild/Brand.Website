using Brand.Core.Services;
using Umbraco.Cms.Core.Events;
using Umbraco.Cms.Core.Notifications;

namespace Brand.Core.Notifications;

// Cache-refresher notifications fire after Umbraco has updated its own published
// cache, so the front end never refetches data that is about to change. They cover
// save, publish, unpublish, move, sort and delete in one place.
public sealed class RevalidateOnCacheRefreshHandler(IRevalidationService revalidationService)
    : INotificationAsyncHandler<ContentCacheRefresherNotification>,
        INotificationAsyncHandler<MediaCacheRefresherNotification>,
        INotificationAsyncHandler<DictionaryCacheRefresherNotification>
{
    public Task HandleAsync(
        ContentCacheRefresherNotification notification,
        CancellationToken cancellationToken
    ) => revalidationService.RevalidateAsync(cancellationToken);

    public Task HandleAsync(
        MediaCacheRefresherNotification notification,
        CancellationToken cancellationToken
    ) => revalidationService.RevalidateAsync(cancellationToken);

    public Task HandleAsync(
        DictionaryCacheRefresherNotification notification,
        CancellationToken cancellationToken
    ) => revalidationService.RevalidateAsync(cancellationToken);
}
