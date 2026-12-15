using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Brand.Core.Services;

// ChangeTypes is Umbraco's TreeChangeTypes flags as text ("RefreshNode", "RefreshBranch", "Remove", ...).
public sealed record RevalidationItem(Guid Key, string ChangeTypes);

// Kind is "content", "media" or "dictionary". Content sends Items; dictionary sends Keys
// (full dotted ItemKeys such as "Common.ReadMore"). Empty means "expire everything of that kind".
public sealed record RevalidationRequest(
    string Kind,
    IReadOnlyList<RevalidationItem> Items,
    IReadOnlyList<string> Keys = null
);

public interface IRevalidationService
{
    void Revalidate(RevalidationRequest request);
}

// Tells the Next.js front end what changed, so it expires only the matching cache tags.
// Sent in the background: Next calls back into Umbraco to resolve keys to paths, and a
// cold dev compile can take seconds, so a save must not wait for it. Failures are logged,
// never thrown; the cache then expires on its normal revalidate interval instead.
public sealed class RevalidationService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<RevalidationService> logger
) : IRevalidationService
{
    public void Revalidate(RevalidationRequest request)
    {
        var url = configuration["Headless:RevalidateUrl"];
        var secret = configuration["Headless:Secret"];
        if (string.IsNullOrEmpty(url) || string.IsNullOrEmpty(secret))
        {
            return;
        }

        _ = Task.Run(() => SendAsync(url, secret, request));
    }

    private async Task SendAsync(string url, string secret, RevalidationRequest request)
    {
        try
        {
            using var client = httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var message = new HttpRequestMessage(HttpMethod.Post, url)
            {
                Content = JsonContent.Create(request),
            };
            message.Headers.Add("x-revalidate-secret", secret);
            using var response = await client.SendAsync(message);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning(
                    "Front-end revalidation returned {StatusCode}",
                    (int)response.StatusCode
                );
            }
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            logger.LogWarning(e, "Front-end revalidation failed");
        }
    }
}
