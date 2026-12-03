using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging;
using Umbraco.Cms.Core;
using Umbraco.Cms.Core.Configuration.Models;
using Umbraco.Cms.Core.Events;
using Umbraco.Cms.Core.Notifications;

namespace Brand.Core.Notifications;

// SQLite stores the journal mode in the database file, so a DB copied in from elsewhere
// (a hand swap, a restore) keeps whatever mode it was saved with. In rollback-journal
// mode readers and writers block each other and requests hit 30s "database is locked"
// timeouts; the backup sidecar also assumes WAL. Put the file back into WAL on boot.
public sealed class EnsureSqliteWalHandler(
    IOptionsMonitor<ConnectionStrings> connectionStrings,
    ILogger<EnsureSqliteWalHandler> logger
) : INotificationHandler<UmbracoApplicationStartingNotification>
{
    public void Handle(UmbracoApplicationStartingNotification notification)
    {
        var options = connectionStrings.Get(Constants.System.UmbracoConnectionName);
        if (options.ProviderName != "Microsoft.Data.Sqlite")
        {
            return;
        }

        try
        {
            // Umbraco's options have |DataDirectory| already resolved; raw config does not.
            using var connection = new SqliteConnection(options.ConnectionString);
            connection.Open();
            using var command = connection.CreateCommand();
            command.CommandText = "PRAGMA journal_mode";
            var mode = command.ExecuteScalar() as string;
            if (string.Equals(mode, "wal", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            command.CommandText = "PRAGMA busy_timeout = 30000";
            command.ExecuteNonQuery();
            command.CommandText = "PRAGMA journal_mode = WAL";
            var result = command.ExecuteScalar() as string;
            logger.LogWarning("SQLite journal mode was {From}; switched to {To}", mode, result);
        }
        catch (Exception ex)
        {
            // Never block boot over this: the site still works in rollback mode, only slower.
            logger.LogError(ex, "Could not switch the SQLite database to WAL mode");
        }
    }
}
