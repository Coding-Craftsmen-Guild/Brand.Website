using Brand.Core.Services;
using Umbraco.Cms.Core.Cache;
using Umbraco.Cms.Core.Events;
using Umbraco.Cms.Core.Notifications;

namespace Brand.Core.Notifications;

// Cache-refresher notifications fire after Umbraco has updated its own published
// cache, so the front end never refetches data that is about to change. They cover
// save, publish, unpublish, move, sort and delete in one place.
public sealed class RevalidateOnCacheRefreshHandler(IRevalidationService revalidationService)
    : INotificationHandler<ContentCacheRefresherNotification>,
        INotificationHandler<MediaCacheRefresherNotification>,
        INotificationHandler<DictionaryCacheRefresherNotification>
{
    // A refresh-all message carries no payloads; an empty list makes Next expire all content.
    public void Handle(ContentCacheRefresherNotification notification) =>
        revalidationService.Revalidate(
            new RevalidationRequest(
                "content",
                notification.MessageObject is ContentCacheRefresher.JsonPayload[] payloads
                    ? payloads
                        .Where(p => !p.Blueprint && p.Key.HasValue)
                        .Select(p => new RevalidationItem(p.Key.Value, p.ChangeTypes.ToString()))
                        .ToList()
                    : []
            )
        );

    public void Handle(MediaCacheRefresherNotification notification) =>
        revalidationService.Revalidate(new RevalidationRequest("media", []));

    public void Handle(DictionaryCacheRefresherNotification notification) =>
        revalidationService.Revalidate(new RevalidationRequest("dictionary", []));
}
