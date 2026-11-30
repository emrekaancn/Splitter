namespace Split.Models;

public class TransferView
{
    public int FromUserId { get; set; }
    public int ToUserId { get; set; }
    public string From { get; set; } = "";
    public string To { get; set; } = "";
    public decimal Amount { get; set; }
}
