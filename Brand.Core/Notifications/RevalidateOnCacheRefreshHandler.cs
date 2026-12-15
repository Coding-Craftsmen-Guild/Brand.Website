using Brand.Core.Services;
using Umbraco.Cms.Core.Cache;
using Umbraco.Cms.Core.Events;
using Umbraco.Cms.Core.Models;
using Umbraco.Cms.Core.Notifications;

namespace Brand.Core.Notifications;

// Cache-refresher notifications fire after Umbraco has updated its own published
// cache, so the front end never refetches data that is about to change. They cover
// save, publish, unpublish, move, sort and delete in one place.
// Dictionary uses the item notifications instead: its refresher only carries an int id,
// which no longer resolves after a delete, while these carry the item and its ItemKey.
public sealed class RevalidateOnCacheRefreshHandler(IRevalidationService revalidationService)
    : INotificationHandler<ContentCacheRefresherNotification>,
        INotificationHandler<MediaCacheRefresherNotification>,
        INotificationHandler<DictionaryItemSavedNotification>,
        INotificationHandler<DictionaryItemDeletedNotification>,
        INotificationHandler<DictionaryItemMovedNotification>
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

    // A rename or re-parent leaves the old namespace cached under a key we no longer know,
    // so it expires every namespace.
    public void Handle(DictionaryItemSavedNotification notification) =>
        RevalidateDictionary(
            notification.SavedEntities.Any(i =>
                !i.WasPropertyDirty(nameof(IDictionaryItem.Id))
                && (
                    i.WasPropertyDirty(nameof(IDictionaryItem.ItemKey))
                    || i.WasPropertyDirty(nameof(IDictionaryItem.ParentId))
                )
            )
                ? []
                : notification.SavedEntities
        );

    // A delete takes descendants with it, and their deeper namespace tags aren't prefixes of the deleted key.
    public void Handle(DictionaryItemDeletedNotification notification) => RevalidateDictionary([]);

    public void Handle(DictionaryItemMovedNotification notification) => RevalidateDictionary([]);

    private void RevalidateDictionary(IEnumerable<IDictionaryItem> items) =>
        revalidationService.Revalidate(
            new RevalidationRequest("dictionary", [], items.Select(i => i.ItemKey).ToList())
        );
}
